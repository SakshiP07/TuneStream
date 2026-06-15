from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate, ChangePasswordRequest
from app.utils.security import get_password_hash, verify_password, create_access_token


class AuthService:
    @staticmethod
    def register_user(db: Session, user_in: UserCreate) -> User:
        existing_username = db.query(User).filter(User.username == user_in.username).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already exists.",
            )

        existing_email = db.query(User).filter(User.email == user_in.email).first()
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already exists.",
            )

        db_user = User(
            username=user_in.username,
            email=user_in.email,
            hashed_password=get_password_hash(user_in.password),
            full_name=user_in.full_name,
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user

    @staticmethod
    def authenticate_user(db: Session, username_or_email: str, password: str) -> dict:
        user = db.query(User).filter(
            (User.username == username_or_email) | (User.email == username_or_email)
        ).first()

        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account not found. Please register first.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not verify_password(password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect password.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        access_token = create_access_token(data={"sub": str(user.id)})
        return {"access_token": access_token, "token_type": "bearer"}

    @staticmethod
    def update_profile(db: Session, user: User, updates: UserUpdate) -> User:
        if updates.username and updates.username != user.username:
            existing = db.query(User).filter(User.username == updates.username).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already exists.",
                )
            user.username = updates.username

        if updates.email and updates.email != user.email:
            existing = db.query(User).filter(User.email == updates.email).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already exists.",
                )
            user.email = updates.email

        if updates.full_name is not None:
            user.full_name = updates.full_name
        if updates.bio is not None:
            user.bio = updates.bio

        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def change_password(db: Session, user: User, payload: ChangePasswordRequest) -> dict:
        if not verify_password(payload.current_password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Incorrect password.",
            )

        user.hashed_password = get_password_hash(payload.new_password)
        db.commit()
        return {"detail": "Password updated successfully."}

    @staticmethod
    def get_user_stats(db: Session, user: User) -> dict:
        from app.models.playlist import Playlist
        from app.models.song import Song
        from app.models.user import ListeningHistory

        playlists_count = db.query(Playlist).filter(Playlist.user_id == user.id).count()
        songs_uploaded = db.query(Song).filter(Song.uploaded_by == user.id).count()
        recently_played = db.query(ListeningHistory).filter(
            ListeningHistory.user_id == user.id
        ).count()

        return {
            "playlists_created": playlists_count,
            "songs_uploaded": songs_uploaded,
            "recently_played": recently_played,
        }
