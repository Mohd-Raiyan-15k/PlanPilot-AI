# from django.contrib import admin
# from .models import Comment, Project, Task

# admin.site.register(Project)
# admin.site.register(Task)
# admin.site.register(Comment)


from django.contrib import admin
from .models import Project, Task, Activity


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'owner', 'created_at')
    search_fields = ('name', 'description')
    list_filter = ('created_at',)
    filter_horizontal = ('members',)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('title', 'project', 'status', 'priority')
    search_fields = ('title',)
    list_filter = ('status', 'priority')


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ('project', 'actor', 'action', 'created_at')
    search_fields = ('action',)
    list_filter = ('created_at',)