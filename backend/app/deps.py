from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.database import get_db
from app.utils.security import decode_access_token
from app.models import User

# Configures the standard OAuth2 Bearer token authentication scheme
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def get_current_user(
    db: Session = Depends(get_db),
    token: str = Depends(oauth2_scheme)
) -> User:
    """
    Decodes the JWT access token and yields the current database User object.
    Raises 401 Unauthorized if the token is invalid or the user is not found.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    # Decode token payload
    payload = decode_access_token(token)
    if payload is None:
        raise credentials_exception
        
    user_id_raw = payload.get("sub")
    if user_id_raw is None:
        raise credentials_exception
        
    try:
        user_id = int(user_id_raw)
    except (ValueError, TypeError):
        raise credentials_exception
        
    # Fetch user from DB
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
        
    return user
