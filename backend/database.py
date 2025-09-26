from sqlmodel import SQLModel, Field, create_engine
from typing import Optional
from datetime import date
from dotenv import load_dotenv
import os

load_dotenv()

class Vocabulary(SQLModel, table=True, extend_existing=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    word: str
    meaning: str
    synonyms: str
    antonyms: str
    examples: str

class ReviewedWords(SQLModel, table=True, extend_existing=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    word: str
    review_date: date

class DailyScore(SQLModel, table=True, extend_existing=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    score_date: date
    correct: int = Field(default=0)
    incorrect: int = Field(default=0)

def create_tables():
    """Creates the database tables for Vocabulary, ReviewedWords, and DailyScore."""
    engine = create_engine(os.getenv('DB_URI'))
    SQLModel.metadata.create_all(engine)
    return engine