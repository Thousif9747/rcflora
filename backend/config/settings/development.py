from .base import *
import os

DEBUG = True
LOCAL_ADMIN_LOGIN = True
ALLOWED_HOSTS = ['*']
CORS_ALLOW_ALL_ORIGINS = True

# Development Database (SQLite for easy setup)
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# Development Cache (Local Memory)
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
    }
}

INSTALLED_APPS += ['django_extensions']

STATIC_ROOT = BASE_DIR / 'staticfiles'
_configured_media_root = config('MEDIA_ROOT', default=str(BASE_DIR / 'media'))
# The shared .env uses Docker's `/app/media` mount. On Windows that path is
# interpreted as `C:\app\media`, which is outside the project and commonly
# unwritable. Keep the Docker path on POSIX, but use the local backend media
# directory for native Windows development.
MEDIA_ROOT = (
    BASE_DIR / 'media'
    if os.name == 'nt' and str(_configured_media_root).startswith('/')
    else _configured_media_root
)

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '[{levelname}] {name}: {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'WARNING',
    },
    'loggers': {
        'apps.notifications': {
            'handlers': ['console'],
            'level': 'DEBUG',
            'propagate': False,
        },
    },
}

# Email configuration
# Set EMAIL_HOST / EMAIL_HOST_USER / EMAIL_HOST_PASSWORD in .env for Brevo SMTP.
# Falls back to console logging if not configured.
EMAIL_BACKEND = config('EMAIL_BACKEND', default='django.core.mail.backends.console.EmailBackend')
EMAIL_HOST = config('EMAIL_HOST', default='')
EMAIL_PORT = config('EMAIL_PORT', default=587, cast=int)
EMAIL_HOST_USER = config('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = config('EMAIL_HOST_PASSWORD', default='')
EMAIL_USE_TLS = config('EMAIL_USE_TLS', default=True, cast=bool)
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default='RC Flora <support@example.invalid>')

# Auto-switch to SMTP if credentials are provided
if EMAIL_HOST and EMAIL_HOST_USER and EMAIL_HOST_PASSWORD:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'

# Relax throttling limits in development for interactive testing
try:
    REST_FRAMEWORK  # defined in base.py
except NameError:
    REST_FRAMEWORK = {}

REST_FRAMEWORK.setdefault('DEFAULT_THROTTLE_RATES', {})
REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'].update({
    'anon': '1000000/hour',
    'user': '1000000/hour',
})
