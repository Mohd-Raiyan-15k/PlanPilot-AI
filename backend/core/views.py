from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Count, Q
from django.http import JsonResponse
from rest_framework import generics, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView

from .ai import call_ai
from .models import Activity, Project, Task
from .serializers import (ActivitySerializer, CommentSerializer, ProjectSerializer,
                          EmailTokenObtainPairSerializer, RegisterSerializer, TaskSerializer, UserAdminSerializer,
                          UserProfileSerializer, UserSerializer)


def user_projects(user):
    if user.is_staff:
        return Project.objects.all()
    return Project.objects.filter(Q(owner=user) | Q(members=user)).distinct()


def record_activity(project, actor, action, task=None, details=""):
    Activity.objects.create(
        project=project,
        task=task,
        actor=actor,
        action=action,
        task_title=task.title if task else "",
        details=details[:400],
    )


def health_check(request):
    return JsonResponse({"status": "ok"})


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class EmailLoginView(TokenObtainPairView):
    serializer_class = EmailTokenObtainPairSerializer


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserProfileSerializer

    def get_object(self):
        return self.request.user


class UserManagementViewSet(viewsets.ModelViewSet):
    serializer_class = UserAdminSerializer
    permission_classes = [permissions.IsAdminUser]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return User.objects.order_by("username")

    def perform_destroy(self, instance):
        if instance.is_staff or instance.is_superuser:
            raise PermissionDenied("Only employee accounts can be deleted here.")
        with transaction.atomic():
            owned_projects = list(Project.objects.filter(owner=instance))
            for project in owned_projects:
                record_activity(
                    project,
                    self.request.user,
                    "project_transferred",
                    details=f"Transferred ownership from {instance.username} to {self.request.user.username}",
                )
                project.owner = self.request.user
                project.save(update_fields=["owner"])
            instance.delete()


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer

    def get_queryset(self):
        return user_projects(self.request.user)

    def perform_create(self, serializer):
        project = serializer.save(owner=self.request.user)
        project.members.add(self.request.user)

    def _owner_only(self, project):
        if project.owner != self.request.user:
            raise PermissionDenied("Only the project owner can do this.")

    def perform_update(self, serializer):
        self._owner_only(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._owner_only(instance)
        instance.delete()

    @action(detail=True, methods=["post"])
    def add_member(self, request, pk=None):
        project = self.get_object()
        if project.owner != request.user and not request.user.is_staff:
            raise PermissionDenied("Only the project owner or an admin can add members.")
        try:
            user = User.objects.get(username=request.data.get("username", ""))
        except User.DoesNotExist:
            raise ValidationError({"username": "No user with that username."})
        project.members.add(user)
        record_activity(project, request.user, "member_added", details=f"Added {user.username} to the project")
        return Response(ProjectSerializer(project).data)

    @action(detail=True, methods=["get"])
    def activity(self, request, pk=None):
        project = self.get_object()
        entries = project.activities.select_related("actor", "task")[:50]
        return Response(ActivitySerializer(entries, many=True).data)

    @action(detail=True, methods=["get"])
    def stats(self, request, pk=None):
        tasks = self.get_object().tasks
        by_status = {r["status"]: r["n"] for r in tasks.values("status").annotate(n=Count("id"))}
        by_priority = {r["priority"]: r["n"] for r in tasks.values("priority").annotate(n=Count("id"))}
        total = tasks.count()
        done = by_status.get("done", 0)
        return Response({
            "total": total,
            "by_status": by_status,
            "by_priority": by_priority,
            "completion_pct": round(done * 100 / total) if total else 0,
        })

    @action(detail=True, methods=["post"], url_path="ai/summary")
    def ai_summary(self, request, pk=None):
        project = self.get_object()
        tasks = [{"title": t.title, "status": t.status, "priority": t.priority,
                  "due_date": str(t.due_date) if t.due_date else None}
                 for t in project.tasks.all()]
        return Response(call_ai("/summarize", {"project_name": project.name,
                                               "description": project.description, "tasks": tasks}))


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer

    def get_queryset(self):
        qs = Task.objects.filter(project__in=user_projects(self.request.user))
        project_id = self.request.query_params.get("project")
        return qs.filter(project_id=project_id) if project_id else qs

    def perform_create(self, serializer):
        if serializer.validated_data["project"] not in user_projects(self.request.user):
            raise PermissionDenied("You are not a member of this project.")
        task = serializer.save()
        record_activity(task.project, self.request.user, "task_created", task, "Created task")

    def perform_update(self, serializer):
        task = serializer.instance
        if not self.request.user.is_staff:
            if task.assignee_id and task.assignee_id != self.request.user.id:
                raise PermissionDenied("Employees can only update their own assigned tasks.")
            assignee = serializer.validated_data.get("assignee", task.assignee)
            if assignee and assignee != self.request.user:
                raise PermissionDenied("Employees can only assign tasks to themselves.")
        changes = []
        values = serializer.validated_data
        if "title" in values and values["title"] != task.title:
            changes.append("Renamed task")
        if "status" in values and values["status"] != task.status:
            labels = dict(Task.Status.choices)
            changes.append(f"Moved from {labels.get(task.status, task.status)} to {labels.get(values['status'], values['status'])}")
        if "priority" in values and values["priority"] != task.priority:
            changes.append(f"Changed priority to {values['priority']}")
        if "assignee" in values and values["assignee"] != task.assignee:
            previous = task.assignee.username if task.assignee else "Unassigned"
            current = values["assignee"].username if values["assignee"] else "Unassigned"
            changes.append(f"Reassigned from {previous} to {current}")
        if "due_date" in values and values["due_date"] != task.due_date:
            due_date = values["due_date"].isoformat() if values["due_date"] else "no due date"
            changes.append(f"Set due date to {due_date}")
        if "description" in values and values["description"] != task.description:
            changes.append("Updated task description")
        task = serializer.save()
        if changes:
            record_activity(task.project, self.request.user, "task_updated", task, "; ".join(changes))

    def perform_destroy(self, instance):
        if not self.request.user.is_staff and instance.assignee_id != self.request.user.id:
            raise PermissionDenied("Employees can only delete their own assigned tasks.")
        record_activity(instance.project, self.request.user, "task_deleted", instance, f"Deleted task: {instance.title}")
        instance.delete()

    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        task = self.get_object()
        if request.method == "POST":
            if not request.user.is_staff and task.assignee_id != request.user.id:
                raise PermissionDenied("Employees can only comment on their own assigned tasks.")
            s = CommentSerializer(data=request.data)
            s.is_valid(raise_exception=True)
            s.save(task=task, author=request.user)
            record_activity(task.project, request.user, "comment_added", task, "Added a comment")
            return Response(s.data, status=201)
        return Response(CommentSerializer(task.comments.all(), many=True).data)

    @action(detail=True, methods=["post"], url_path="ai/breakdown")
    def ai_breakdown(self, request, pk=None):
        """Ask the AI to split a task into subtasks. Pass {"create": true} to save them as tasks."""
        task = self.get_object()
        if not request.user.is_staff and task.assignee_id != request.user.id:
            raise PermissionDenied("Employees can only split their own assigned tasks.")
        result = call_ai("/breakdown", {"title": task.title, "description": task.description})
        if request.data.get("create"):
            subtasks = [
                Task(project=task.project, title=t[:200], priority=task.priority)
                for t in result.get("subtasks", [])
            ]
            for subtask in subtasks:
                subtask.save()
                record_activity(task.project, request.user, "task_created_by_ai", subtask, "Created task with AI")
        return Response(result)
