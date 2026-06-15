from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.playlist import Playlist
from app.models.song import Song
from app.models.user import User
from app.schemas.song import PlaylistCreate, PlaylistUpdate, PlaylistResponse, PlaylistAddSong
from app.deps import get_current_user

router = APIRouter(prefix="/playlists", tags=["Playlists"])

@router.post("", response_model=PlaylistResponse, status_code=status.HTTP_201_CREATED)
def create_playlist(
    playlist_in: PlaylistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Creates a new playlist for the authenticated user.
    """
    db_playlist = Playlist(
        name=playlist_in.name,
        description=playlist_in.description,
        user_id=current_user.id
    )
    db.add(db_playlist)
    db.commit()
    db.refresh(db_playlist)
    return db_playlist


@router.get("", response_model=List[PlaylistResponse])
def get_user_playlists(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns all playlists owned by the authenticated user.
    """
    return db.query(Playlist).filter(Playlist.user_id == current_user.id).all()


@router.put("/{playlist_id}", response_model=PlaylistResponse)
def update_playlist(
    playlist_id: int,
    playlist_in: PlaylistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
    if playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to modify this playlist.")

    if playlist_in.name is not None:
        playlist.name = playlist_in.name
    if playlist_in.description is not None:
        playlist.description = playlist_in.description

    db.commit()
    db.refresh(playlist)
    return playlist


@router.get("/{playlist_id}", response_model=PlaylistResponse)
def get_playlist_details(
    playlist_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns details of a specific playlist.
    """
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Playlist not found."
        )
    
    # Ensure user owns this playlist
    if playlist.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this playlist."
        )
        
    return playlist


@router.post("/{playlist_id}/songs", response_model=PlaylistResponse)
def add_song_to_playlist(
    playlist_id: int,
    payload: PlaylistAddSong,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Adds a song to the specified playlist.
    """
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
        
    if playlist.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this playlist."
        )

    song = db.query(Song).filter(Song.id == payload.song_id).first()
    if not song:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found.")

    if song in playlist.songs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Song is already in this playlist."
        )

    playlist.songs.append(song)
    db.commit()
    db.refresh(playlist)
    return playlist


@router.delete("/{playlist_id}/songs/{song_id}", response_model=PlaylistResponse)
def remove_song_from_playlist(
    playlist_id: int,
    song_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Removes a song from the specified playlist.
    """
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
        
    if playlist.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this playlist."
        )

    song = db.query(Song).filter(Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Song not found.")

    if song not in playlist.songs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Song is not in this playlist."
        )

    playlist.songs.remove(song)
    db.commit()
    db.refresh(playlist)
    return playlist


@router.delete("/{playlist_id}", status_code=status.HTTP_200_OK)
def delete_playlist(
    playlist_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Deletes a playlist.
    """
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")

    if playlist.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this playlist."
        )

    db.delete(playlist)
    db.commit()
    return {"detail": "Playlist deleted successfully."}
