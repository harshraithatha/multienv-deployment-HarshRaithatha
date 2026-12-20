# Backend - DEVELOPMENT
FROM python:3.12-slim

# Don't create .pyc files and print logs straight away
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python packages first so this layer is cached
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the app code
COPY . .

EXPOSE 3001

# Flask's built-in server with debug mode and auto-reload (good for development)
CMD ["python", "app.py"]
