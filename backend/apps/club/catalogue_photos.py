import json
from io import BytesIO
from pathlib import PurePosixPath
from uuid import uuid4

from django.core.files.base import ContentFile
from django.db import transaction
from django.http import FileResponse, Http404
from django.urls import reverse
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers


class CataloguePhotoField(serializers.FileField):
    def to_internal_value(self, data):
        upload = super().to_internal_value(data)
        if upload.size > 4 * 1024 * 1024:
            raise serializers.ValidationError("Upload a photo no larger than 4 MB.")
        try:
            with Image.open(upload, formats=("JPEG", "PNG", "WEBP")) as image:
                if image.width * image.height > 12_000_000 or getattr(image, "is_animated", False):
                    raise serializers.ValidationError("Use a still photo with at most 12 megapixels.")
                cleaned = ImageOps.exif_transpose(image).convert("RGB")
                cleaned.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
                result = BytesIO()
                cleaned.save(result, "JPEG", quality=88)
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
            raise serializers.ValidationError("Upload a valid JPEG, PNG or WebP photo.") from None
        return ContentFile(result.getvalue(), name=f"{uuid4().hex}.jpg")


def photo_url(record):
    if not record.photo:
        return None
    url = reverse(f"public-{record._meta.model_name}-photo", kwargs={"pk": record.pk})
    return url + "?v=" + PurePosixPath(record.photo.name).stem


def photo_response(record):
    if not record.photo:
        raise Http404
    try:
        file = record.photo.open("rb")
    except FileNotFoundError as exc:
        raise Http404 from exc
    response = FileResponse(file, content_type="image/jpeg", filename="photo.jpg")
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


class CataloguePhotoWrites:
    def to_internal_value(self, data):
        if hasattr(data, "getlist"):
            values = data.dict()
            if values.get("enrollmentLimit") == "":
                values["enrollmentLimit"] = None
            for field in ("sportIds", "qualificationLabels"):
                if field in values:
                    try:
                        values[field] = json.loads(values[field])
                    except (TypeError, ValueError) as exc:
                        raise serializers.ValidationError({field: "Expected a JSON list."}) from exc
            data = values
        return super().to_internal_value(data)

    def create(self, validated_data):
        return self._save_photo(super().create, (), validated_data)

    def update(self, instance, validated_data):
        return self._save_photo(super().update, (instance,), validated_data)

    def _save_photo(self, save, args, values):
        if "photo" not in values:
            return save(*args, values)
        photo = values.pop("photo")
        field = self.Meta.model._meta.get_field("photo")
        old = args[0].photo.name if args else ""
        name = field.storage.save(field.generate_filename(None, photo.name), photo) if photo else field.get_default()
        try:
            result = save(*args, values | {"photo": name})
        except Exception:
            if name:
                field.storage.delete(name)
            raise
        if old:
            transaction.on_commit(lambda: field.storage.delete(old), robust=True)
        return result
