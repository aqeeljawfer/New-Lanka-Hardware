FROM python:3.12-slim
WORKDIR /app
COPY . /app
EXPOSE 8766
ENV HOST=0.0.0.0
ENV PORT=8766
CMD ["python", "run.py", "--no-browser"]
