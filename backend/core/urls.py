from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import EmailLoginView, MeView, ProjectViewSet, RegisterView, TaskViewSet, UserManagementViewSet, health_check

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")
router.register("tasks", TaskViewSet, basename="task")
router.register("users", UserManagementViewSet, basename="user")

urlpatterns = [
    path("health/", health_check),
    path("auth/register/", RegisterView.as_view()),
    path("auth/login/", EmailLoginView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", MeView.as_view()),
    path("", include(router.urls)),
]
