# from django.contrib import admin
# from .models import Comment, Project, Task

# admin.site.register(Project)
# admin.site.register(Task)
# admin.site.register(Comment)


from django.contrib import admin
from .models import Project, Task, Comment, Activity


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'owner', 'created_at')
    search_fields = ('name', 'description')
    list_filter = ('created_at',)
    filter_horizontal = ('members',)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('title', 'project', 'status', 'priority', 'assignee', 'due_date')
    search_fields = ('title', 'description')
    list_filter = ('status', 'priority', 'created_at')


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ('task', 'author', 'created_at')
    search_fields = ('text',)
    list_filter = ('created_at',)


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ('project', 'task_title', 'actor', 'action', 'created_at')
    search_fields = ('action', 'task_title', 'details')
    list_filter = ('action', 'created_at')