from django.contrib.auth.models import User
from rest_framework.exceptions import AuthenticationFailed
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Activity, Comment, Project, Task


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    username = None
    email = serializers.EmailField(write_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields.pop(self.username_field, None)

    def validate(self, attrs):
        email = attrs.pop("email").strip()
        try:
            user = User.objects.get(email__iexact=email)
        except (User.DoesNotExist, User.MultipleObjectsReturned):
            raise AuthenticationFailed("Invalid email or password.")

        attrs[self.username_field] = user.get_username()
        return super().validate(attrs)


class RoleField(serializers.Field):
    def to_representation(self, value):
        return "admin" if value else "employee"

    def to_internal_value(self, data):
        if data not in ("admin", "employee"):
            raise serializers.ValidationError("Choose admin or employee.")
        return data == "admin"


class UserSerializer(serializers.ModelSerializer):
    is_admin = serializers.BooleanField(source="is_staff", read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "is_admin"]


class UserProfileSerializer(serializers.ModelSerializer):
    is_admin = serializers.BooleanField(source="is_staff", read_only=True)
    is_superuser = serializers.BooleanField(read_only=True)
    current_password = serializers.CharField(write_only=True, required=False)
    new_password = serializers.CharField(write_only=True, required=False, min_length=6)

    class Meta:
        model = User
        fields = ["id", "username", "email", "is_admin", "is_superuser", "current_password", "new_password"]
        read_only_fields = ["id", "is_admin", "is_superuser"]

    def validate(self, attrs):
        new_password = attrs.get("new_password")
        current_password = attrs.get("current_password")
        if new_password and not current_password:
            raise serializers.ValidationError({"current_password": "Enter your current password to change it."})
        if new_password and not self.instance.check_password(current_password):
            raise serializers.ValidationError({"current_password": "Current password is incorrect."})
        return attrs

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def update(self, instance, validated_data):
        validated_data.pop("current_password", None)
        new_password = validated_data.pop("new_password", None)
        instance = super().update(instance, validated_data)
        if new_password:
            instance.set_password(new_password)
            instance.save(update_fields=["password"])
        return instance


class UserAdminSerializer(serializers.ModelSerializer):
    role = RoleField(source="is_staff", required=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=6, required=False)
    is_superuser = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "role", "password", "is_superuser"]
        read_only_fields = ["id"]

    def validate(self, attrs):
        request = self.context.get("request")
        is_admin = attrs.get("is_staff", self.instance.is_staff if self.instance else False)
        if is_admin and request and not request.user.is_superuser and not (self.instance and self.instance.is_staff):
            raise serializers.ValidationError({"role": "Only a superuser can grant admin access."})
        if self.instance and self.instance.is_superuser and not is_admin:
            raise serializers.ValidationError({"role": "A superuser cannot be changed to an employee."})
        if self.instance and request and self.instance == request.user and not is_admin:
            raise serializers.ValidationError({"role": "You cannot remove your own admin access."})
        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Set an initial password for this employee."})
        if not self.instance and not attrs.get("email", "").strip():
            raise serializers.ValidationError({"email": "Enter an email address for this account."})
        return attrs

    def validate_email(self, value):
        if value and User.objects.filter(email__iexact=value).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, validated_data):
        is_admin = validated_data.pop("is_staff", False)
        password = validated_data.pop("password")
        user = User(**validated_data, is_staff=is_admin)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        instance = super().update(instance, validated_data)
        update_fields = ["username", "email", "is_staff"]
        if password:
            instance.set_password(password)
            update_fields.append("password")
        instance.save(update_fields=update_fields)
        return instance


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    email = serializers.EmailField(allow_blank=False)

    class Meta:
        model = User
        fields = ["id", "username", "email", "password"]

    def create(self, data):
        return User.objects.create_user(**data)

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value


class ProjectSerializer(serializers.ModelSerializer):
    owner = serializers.CharField(source="owner.username", read_only=True)
    members = UserSerializer(many=True, read_only=True)
    task_count = serializers.IntegerField(source="tasks.count", read_only=True)

    class Meta:
        model = Project
        fields = ["id", "name", "description", "owner", "members", "task_count", "created_at"]


class TaskSerializer(serializers.ModelSerializer):
    assignee_name = serializers.CharField(source="assignee.username", read_only=True)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        project = attrs.get("project", getattr(self.instance, "project", None))
        assignee = attrs.get("assignee", getattr(self.instance, "assignee", None))
        status = attrs.get("status", getattr(self.instance, "status", Task.Status.TODO))
        if project and assignee and not project.members.filter(pk=assignee.pk).exists():
            raise serializers.ValidationError({"assignee": "Choose a member of this project."})
        request = self.context.get("request")
        if request and not request.user.is_staff and "assignee" in attrs and assignee and assignee != request.user:
            raise serializers.ValidationError({"assignee": "Employees can only assign tasks to themselves."})
        if status != Task.Status.TODO and not assignee:
            raise serializers.ValidationError({"assignee": "Assign this task to a project member before starting or completing it."})
        return attrs

    class Meta:
        model = Task
        fields = ["id", "project", "title", "description", "status", "priority",
                  "assignee", "assignee_name", "due_date", "created_at"]


class CommentSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()

    def get_author(self, obj):
        return obj.author.username if obj.author else "Former employee"

    class Meta:
        model = Comment
        fields = ["id", "author", "text", "created_at"]


class ActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = ["id", "actor_name", "action", "task_title", "details", "created_at"]

    def get_actor_name(self, obj):
        return obj.actor.username if obj.actor else "Former user"
