from unittest.mock import patch
from django.contrib.auth.models import User
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from .models import Activity, Comment, Project, Task


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class FlowTests(APITestCase):
    def login(self, name="alice"):
        email = f"{name}@example.com"
        self.client.post("/api/auth/register/", {"username": name, "email": email, "password": "secret12"})
        t = self.client.post("/api/auth/login/", {"email": email, "password": "secret12"}).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {t}")

    def test_email_login_is_case_insensitive(self):
        User.objects.create_user("email-user", email="email@example.com", password="secret12")
        response = self.client.post(
            "/api/auth/login/",
            {"email": "EMAIL@EXAMPLE.COM", "password": "secret12"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)

    def test_full_flow(self):
        self.login()
        user_id = self.client.get("/api/auth/me/").data["id"]
        p = self.client.post("/api/projects/", {"name": "Demo"}).data
        t = self.client.post("/api/tasks/", {"project": p["id"], "title": "Ship", "assignee": user_id}, format="json").data
        moved = self.client.patch(f"/api/tasks/{t['id']}/", {"status": "done"}, format="json")
        self.assertEqual(moved.status_code, status.HTTP_200_OK)
        s = self.client.get(f"/api/projects/{p['id']}/stats/").data
        self.assertEqual(s["completion_pct"], 100)
        c = self.client.post(f"/api/tasks/{t['id']}/comments/", {"text": "hi"})
        self.assertEqual(c.status_code, 201)

    def test_isolation(self):
        self.login("alice")
        p = self.client.post("/api/projects/", {"name": "Private"}).data
        self.login("bob")
        self.assertEqual(self.client.get("/api/projects/").data, [])
        r = self.client.post("/api/tasks/", {"project": p["id"], "title": "x"})
        self.assertEqual(r.status_code, 403)

    def test_ai_breakdown_creates_tasks(self):
        self.login()
        user_id = self.client.get("/api/auth/me/").data["id"]
        p = self.client.post("/api/projects/", {"name": "Demo"}).data
        t = self.client.post("/api/tasks/", {"project": p["id"], "title": "Launch", "assignee": user_id}, format="json").data
        with patch("core.views.call_ai", return_value={"subtasks": ["a", "b"]}):
            self.client.post(f"/api/tasks/{t['id']}/ai/breakdown/", {"create": True}, format="json")
        self.assertEqual(len(self.client.get(f"/api/tasks/?project={p['id']}").data), 3)

    def test_health_endpoint_is_public(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"status": "ok"})


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class RolePermissionTests(APITestCase):
    def setUp(self):
        self.employee = User.objects.create_user("employee", password="secret12", email="employee@example.com")
        self.coworker = User.objects.create_user("coworker", password="secret12")
        self.admin = User.objects.create_user("admin", password="secret12", is_staff=True)
        self.superuser = User.objects.create_superuser("root", "root@example.com", "secret12")
        self.project = Project.objects.create(name="Team project", owner=self.employee)
        self.project.members.add(self.employee, self.coworker)
        self.unassigned = Task.objects.create(project=self.project, title="Available")
        self.coworker_task = Task.objects.create(project=self.project, title="Coworker task", assignee=self.coworker)

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def test_employee_can_self_assign_and_work_own_task(self):
        self.authenticate(self.employee)
        assigned = self.client.patch(
            f"/api/tasks/{self.unassigned.id}/", {"assignee": self.employee.id}, format="json"
        )
        self.assertEqual(assigned.status_code, status.HTTP_200_OK)
        started = self.client.patch(
            f"/api/tasks/{self.unassigned.id}/", {"status": Task.Status.IN_PROGRESS}, format="json"
        )
        self.assertEqual(started.status_code, status.HTTP_200_OK)

    def test_employee_cannot_assign_to_someone_else(self):
        self.authenticate(self.employee)
        response = self.client.patch(
            f"/api/tasks/{self.unassigned.id}/", {"assignee": self.coworker.id}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.unassigned.refresh_from_db()
        self.assertIsNone(self.unassigned.assignee)

    def test_unassigned_task_cannot_start_or_complete(self):
        self.authenticate(self.employee)
        for new_status in (Task.Status.IN_PROGRESS, Task.Status.DONE):
            response = self.client.patch(
                f"/api/tasks/{self.unassigned.id}/", {"status": new_status}, format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.unassigned.refresh_from_db()
        self.assertEqual(self.unassigned.status, Task.Status.TODO)

    def test_due_dates_and_project_activity_are_recorded(self):
        self.authenticate(self.employee)
        created = self.client.post("/api/tasks/", {
            "project": self.project.id,
            "title": "Prepare release",
            "assignee": self.employee.id,
            "due_date": "2099-01-10",
        }, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        task_id = created.data["id"]
        self.assertEqual(created.data["due_date"], "2099-01-10")
        updated = self.client.patch(
            f"/api/tasks/{task_id}/", {"due_date": "2099-01-12"}, format="json"
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data["due_date"], "2099-01-12")
        comment = self.client.post(
            f"/api/tasks/{task_id}/comments/", {"text": "I am on it"}, format="json"
        )
        self.assertEqual(comment.status_code, status.HTTP_201_CREATED)
        feed = self.client.get(f"/api/projects/{self.project.id}/activity/")
        self.assertEqual(feed.status_code, status.HTTP_200_OK)
        self.assertEqual(len(feed.data), 3)
        self.assertIn("2099-01-12", feed.data[1]["details"])
        self.assertEqual(feed.data[0]["action"], "comment_added")

    def test_nonmember_cannot_read_project_activity(self):
        outsider = User.objects.create_user("outsider", password="secret12")
        self.authenticate(outsider)
        response = self.client.get(f"/api/projects/{self.project.id}/activity/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_employee_cannot_change_or_delete_another_employees_task(self):
        self.authenticate(self.employee)
        changed = self.client.patch(
            f"/api/tasks/{self.coworker_task.id}/", {"status": Task.Status.DONE}, format="json"
        )
        deleted = self.client.delete(f"/api/tasks/{self.coworker_task.id}/")
        comment = self.client.post(
            f"/api/tasks/{self.coworker_task.id}/comments/", {"text": "Not my task"}, format="json"
        )
        with patch("core.views.call_ai", return_value={"subtasks": ["unexpected"]}):
            breakdown = self.client.post(
                f"/api/tasks/{self.coworker_task.id}/ai/breakdown/", {"create": True}, format="json"
            )
        self.assertEqual(changed.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(deleted.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(comment.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(breakdown.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Task.objects.filter(pk=self.coworker_task.id).exists())

    def test_admin_and_superuser_can_assign_any_project_member(self):
        for user in (self.admin, self.superuser):
            task = Task.objects.create(project=self.project, title=f"For {user.username}")
            self.authenticate(user)
            self.assertIn(self.project.id, [project["id"] for project in self.client.get("/api/projects/").data])
            response = self.client.patch(
                f"/api/tasks/{task.id}/", {"assignee": self.coworker.id}, format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            task.refresh_from_db()
            self.assertEqual(task.assignee, self.coworker)

    def test_user_directory_is_admin_only(self):
        self.authenticate(self.employee)
        self.assertEqual(self.client.get("/api/users/").status_code, status.HTTP_403_FORBIDDEN)
        self.authenticate(self.admin)
        response = self.client.get("/api/users/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual({u["username"] for u in response.data}, {"employee", "coworker", "admin", "root"})

    def test_only_superuser_can_create_an_admin(self):
        self.authenticate(self.admin)
        denied = self.client.post("/api/users/", {
            "username": "newadmin", "email": "newadmin@example.com", "password": "secret12", "role": "admin"
        }, format="json")
        self.assertEqual(denied.status_code, status.HTTP_400_BAD_REQUEST)
        self.authenticate(self.superuser)
        created = self.client.post("/api/users/", {
            "username": "newadmin", "email": "newadmin@example.com", "password": "secret12", "role": "admin"
        }, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        new_admin = User.objects.get(username="newadmin")
        self.assertTrue(new_admin.is_staff)
        self.assertFalse(new_admin.is_superuser)
        self.assertTrue(new_admin.check_password("secret12"))

    def test_employee_can_only_change_own_profile_and_password(self):
        self.authenticate(self.employee)
        other_profile = self.client.patch("/api/auth/me/", {"username": "intruder"}, format="json")
        self.assertEqual(other_profile.status_code, status.HTTP_200_OK)
        self.assertEqual(other_profile.data["id"], self.employee.id)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.username, "intruder")
        self.assertFalse(self.employee.is_staff)

        bad_password = self.client.patch("/api/auth/me/", {
            "current_password": "wrongpass", "new_password": "newsecret12"
        }, format="json")
        self.assertEqual(bad_password.status_code, status.HTTP_400_BAD_REQUEST)
        good_password = self.client.patch("/api/auth/me/", {
            "current_password": "secret12", "new_password": "newsecret12"
        }, format="json")
        self.assertEqual(good_password.status_code, status.HTTP_200_OK)
        self.employee.refresh_from_db()
        self.assertTrue(self.employee.check_password("newsecret12"))

    def test_admin_cannot_delete_admin_and_employee_delete_preserves_work(self):
        owned_project = Project.objects.create(name="Employee-owned", owner=self.employee)
        owned_project.members.add(self.employee, self.coworker)
        task = Task.objects.create(project=owned_project, title="Assigned work", assignee=self.employee)
        comment = Comment.objects.create(task=task, author=self.employee, text="Keep this note")

        self.authenticate(self.admin)
        admin_delete = self.client.delete(f"/api/users/{self.superuser.id}/")
        self.assertEqual(admin_delete.status_code, status.HTTP_403_FORBIDDEN)
        deleted = self.client.delete(f"/api/users/{self.employee.id}/")
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)

        owned_project.refresh_from_db()
        task.refresh_from_db()
        comment.refresh_from_db()
        self.assertEqual(owned_project.owner, self.admin)
        self.assertEqual(task.assignee_id, None)
        self.assertIsNone(comment.author)
        self.assertTrue(Activity.objects.filter(project=owned_project, action="project_transferred").exists())
        comments = self.client.get(f"/api/tasks/{task.id}/comments/")
        self.assertEqual(comments.data[0]["text"], "Keep this note")
        self.assertEqual(comments.data[0]["author"], "Former employee")
