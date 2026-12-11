from sqlalchemy import create_engine
from sqlalchemy.engine.url import make_url
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.config import settings

database_url = make_url(settings.DATABASE_URL)
# Neon and other providers supply postgresql:// URLs. SQLAlchemy 2.1 loads
# psycopg (v3) for that scheme, so select it explicitly when no driver is set.
if database_url.drivername in {"postgresql", "postgres"}:
    database_url = database_url.set(drivername="postgresql+psycopg")

# Create engine for PostgreSQL
engine = create_engine(
    database_url,
    pool_pre_ping=True
)

# Local session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Declarative base class for models
Base = declarative_base()

# Database Dependency to use in FastAPI endpoints
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
