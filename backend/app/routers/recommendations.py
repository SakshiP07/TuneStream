from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.schemas.song import SongResponse
from app.deps import get_current_user
from app.services.recommendation_service import RecommendationService

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])

@router.get("/genre", response_model=List[SongResponse])
def recommend_by_genre(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieves user genre-based recommendations.
    """
    return RecommendationService.get_genre_recommendations(db, current_user)
