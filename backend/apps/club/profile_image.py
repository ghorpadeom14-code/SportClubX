from urllib.parse import urlsplit


def trusted_google_picture(value):
    if not isinstance(value, str) or len(value) > 500 or any(
        char.isspace() or ord(char) < 33 or char == "\\" for char in value
    ):
        return None
    try:
        url = urlsplit(value)
    except ValueError:
        return None
    if url.scheme == "https" and url.netloc == "lh3.googleusercontent.com" and url.path.startswith("/") and not url.fragment:
        return value
    return None
