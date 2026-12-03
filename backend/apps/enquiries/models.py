from django.db import models


class Enquiry(models.Model):
    class Topic(models.TextChoices):
        GENERAL = 'general', 'General question'
        ORDER = 'order', 'Order support'
        RETURNS = 'returns', 'Returns and replacements'
        GIFTING = 'gifting', 'Corporate gifting'
        GARDEN = 'garden', 'Garden services'

    class Status(models.TextChoices):
        NEW = 'new', 'New'
        IN_PROGRESS = 'in_progress', 'In progress'
        CLOSED = 'closed', 'Closed'

    name = models.CharField(max_length=120)
    email = models.EmailField()
    topic = models.CharField(max_length=12, choices=Topic.choices)
    order_reference = models.CharField(max_length=24, blank=True)
    message = models.TextField(max_length=2000)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.NEW)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', 'pk']

    def __str__(self):
        return f'{self.get_topic_display()} from {self.name}'
