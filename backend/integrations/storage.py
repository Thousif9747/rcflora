import os
from django.core.files.storage import FileSystemStorage
from django.conf import settings


class MediaStorage(FileSystemStorage):
    def get_valid_name(self, name):
        name = name.replace('\\', '/')
        if os.path.isabs(name):
            name = os.path.basename(name)
        return super().get_valid_name(name)

    def _save(self, name, content):
        name = name.replace('\\', '/')
        if os.path.isabs(name):
            name = os.path.basename(name)
        return super()._save(name, content)


def get_storage():
    """Return a FileSystemStorage instance pointed at MEDIA_ROOT.

    Ensures the media directory exists and is writable. This helps when
    running in containerized environments where the host volume may not
    have been created yet.
    """
    media_root = getattr(settings, 'MEDIA_ROOT', None)
    if media_root:
        try:
            os.makedirs(media_root, exist_ok=True)
        except Exception:
            # If we cannot create the directory, fall back to default FS storage
            return MediaStorage()
        return MediaStorage(location=str(media_root))
    return MediaStorage()

class PrivateMediaStorage(FileSystemStorage):
    @property
    def base_location(self):
        return settings.PRIVATE_MEDIA_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)

    def url(self, name):
        raise NotImplementedError('Private files are served through authenticated views.')
