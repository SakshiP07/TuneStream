from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base

class Song(Base):
    __tablename__ = "songs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), index=True, nullable=False)
    artist = Column(String(100), index=True, nullable=False)
    album = Column(String(100), nullable=True)
    genre = Column(String(50), index=True, nullable=False)
    file_path = Column(String(255), nullable=False)
    cover_image = Column(String(255), nullable=True)  # Cover art path or URL
    duration = Column(Integer, nullable=False)  # Duration in seconds
    uploaded_by = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    uploader = relationship("User", back_populates="songs")
    playlists = relationship("Playlist", secondary="playlist_songs", back_populates="songs")
    history = relationship("ListeningHistory", back_populates="song", cascade="all, delete-orphan")
