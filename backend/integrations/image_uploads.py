from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

def validate_upload_image(upload):
    formats = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}
    if upload.size > 5 * 1024 * 1024:
        raise ValidationError({'detail': 'Images must be 5 MB or smaller.'})
    try:
        with Image.open(upload) as image:
            if image.format not in formats or image.width * image.height > 24_000_000:
                raise ValueError('Unsupported image')
            extension = formats[image.format]
            image.verify()
            return extension
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise ValidationError({'detail': 'Upload a valid JPEG, PNG, or WebP image.'}) from error
    finally:
        upload.seek(0)

