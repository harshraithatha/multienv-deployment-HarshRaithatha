# Backend - PRODUCTION
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python packages (includes gunicorn)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the app code
COPY . .

# Run as a normal user, not root
RUN useradd --create-home appuser
USER appuser

EXPOSE 3002

# Gunicorn is a production server: 2 workers, no debug mode, access logs to stdout
CMD ["gunicorn", "--bind", "0.0.0.0:3002", "--workers", "2", "--access-logfile", "-", "--error-logfile", "-", "app:app"]
