FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libmupdf-dev \
    mupdf-tools \
    libgl1 \
    libglib2.0-0 \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./requirements.txt
RUN pip install --upgrade pip && \
    pip install -r requirements.txt

COPY . /app/RAGorch

ENV PYTHONPATH=/app \
    RAGORCH_HOST=0.0.0.0 \
    RAGORCH_PORT=8002 \
    RAGORCH_STORAGE_ROOT=/data/ragorch

VOLUME ["/data/ragorch"]

EXPOSE 8002

CMD ["uvicorn", "RAGorch.main:app", "--host", "0.0.0.0", "--port", "8002"]
