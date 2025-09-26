import asyncio
import os
import uuid
import json
import random
from typing import AsyncIterator, List
from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from prompts import GRE_STUDY_COACH_PROMPT
from pydantic import BaseModel
from dotenv import load_dotenv
from openai.types.responses import ResponseContentPartDoneEvent, ResponseTextDeltaEvent
from agents import (
    Agent,
    SQLiteSession,
    AsyncOpenAI,
    ModelSettings,
    OpenAIChatCompletionsModel,
    RunConfig,
    RawResponsesStreamEvent,
    Runner,
    TResponseInputItem,
    trace,
    set_tracing_export_api_key,
)
from custom_agent import GRE_Essay_Assistant, GREVocabularyAssistant, GREQuantumMathAssistant
from sqlmodel import Session, select
from database import Vocabulary, create_tables

# Initialize FastAPI app
app = FastAPI()

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load environment variables
load_dotenv()
api_key = os.getenv("GEMINI_API_KEY")
tracing_api_key = os.getenv("OPENAI_API_KEY")
set_tracing_export_api_key(tracing_api_key)

# Initialize OpenAI client and model for Gemini
client = AsyncOpenAI(api_key=api_key, base_url="https://generativelanguage.googleapis.com/v1beta/openai/")
model = OpenAIChatCompletionsModel(model="gemini-2.5-flash", openai_client=client)

# Define session input callback to merge new input with session history
def session_input_callback(history: List[TResponseInputItem], new_input: List[TResponseInputItem]) -> List[TResponseInputItem]:
    """Append new input to session history."""
    return history + new_input

# Update RunConfig with session_input_callback
config = RunConfig(
    model=model,
    model_provider=client,
    tracing_disabled=False,
    session_input_callback=session_input_callback
)


# Initialize GRE Agent
GRE_agent = Agent(
    name="GRE_guide_tutor",
    instructions=GRE_STUDY_COACH_PROMPT,
    model_settings=ModelSettings(temperature=0.7),  # Slightly lower for more focused responses
    handoffs=[GREQuantumMathAssistant, GRE_Essay_Assistant, GREVocabularyAssistant]
)

# Create the database engine and tables
engine = create_tables()

# StreamHandler for processing streaming events
# Updated EnhancedStreamHandler
class StreamHandler:
    def __init__(self, result, conversation_id, conversation_agents):
        self.result = result
        self.conversation_id = conversation_id
        self.conversation_agents = conversation_agents

    async def stream_events(self) -> AsyncIterator[str]:
        final_agent = None
        
        async for event in self.result.stream_events():
            if isinstance(event, RawResponsesStreamEvent):
                data = event.data
                if isinstance(data, ResponseTextDeltaEvent):
                    yield json.dumps({"type": "text_delta", "delta": data.delta}) + "\n"
                elif isinstance(data, ResponseContentPartDoneEvent):
                    yield json.dumps({"type": "content_done"}) + "\n"
                    
                    # Try to capture the last agent when content is done
                    try:
                        final_agent = self.result.last_agent
                        if final_agent:
                            self.conversation_agents[self.conversation_id] = final_agent
                            print(f"DEBUG: Last agent captured during content_done: {final_agent.name if hasattr(final_agent, 'name') else 'unknown'}")
                    except Exception as e:
                        print(f"DEBUG: Could not capture last_agent during content_done: {e}")
            else:
                # Handle other event types
                yield json.dumps({"type": event.type if hasattr(event, 'type') else 'unknown'}) + "\n"
        
        # Final attempt to capture the last agent
        if not final_agent:
            try:
                final_agent = self.result.last_agent
                if final_agent:
                    self.conversation_agents[self.conversation_id] = final_agent
                    print(f"DEBUG: Last agent captured at end: {final_agent.name if hasattr(final_agent, 'name') else 'unknown'}")
            except Exception as e:
                print(f"DEBUG: Could not capture last_agent at end: {e}")

In_session = SQLiteSession("conversation_id")
# Pydantic model for user input
class User(BaseModel):
    message: str
    conversation_id: Optional[str] = None

# Dictionary to store current agents per conversation
conversation_agents = {}

@app.post("/chat")
async def chat(user_request: User):
    message = user_request.message.strip()
    conversation_id = user_request.conversation_id or str(uuid.uuid4().hex[:16])

    if not message:
        raise HTTPException(status_code=400, detail="Message is required")

    # Check if user is requesting flashcards
    if "flashcard" in message.lower() or "create flashcards" in message.lower():
        try:
            # Query the SQLModel database for vocabulary (e.g., random 5 words; customize based on message if needed)
            limit = 5  # Default number of flashcards
            
            # Extract number from message if specified (e.g., "create 10 flashcards")
            import re
            number_match = re.search(r'\b(\d+)\s*flashcard', message.lower())
            if number_match:
                limit = min(int(number_match.group(1)), 20)  # Cap at 20 flashcards
            
            with Session(engine) as session:
                all_vocab = session.exec(select(Vocabulary)).all()
                if not all_vocab:
                    # Fallback if DB is empty - use the format expected by your frontend
                    flashcards = [
                        {
                            "word": "abate",
                            "meaning": "To reduce in amount, degree, or intensity; to lessen.",
                            "synonyms": ["diminish", "decrease", "reduce"],
                            "example": "The storm began to abate after midnight."
                        },
                        {
                            "word": "candid",
                            "meaning": "Honest, straightforward, or frank.",
                            "synonyms": ["honest", "frank", "direct"],
                            "example": "She gave a candid assessment of the situation."
                        }
                    ]
                else:
                    selected = random.sample(all_vocab, min(limit, len(all_vocab)))
                    flashcards = [
                        {
                            "word": v.word,
                            "meaning": v.meaning,
                            "synonyms": v.synonyms.split(", ") if v.synonyms else [],
                            "example": v.examples.split(".")[0] + "." if v.examples else "No example available."
                        }
                        for v in selected
                    ]
            
            print(f"DEBUG: Generated {len(flashcards)} flashcards for conversation {conversation_id}")
            
            # Stream the flashcards directly
            async def stream_flashcards():
                yield json.dumps({
                    "type": "conversation_init",
                    "conversation_id": conversation_id
                }) + "\n"
                yield json.dumps({"type": "text_delta", "delta": flashcards}) + "\n"
                yield json.dumps({"type": "content_done"}) + "\n"
            
            return StreamingResponse(
                stream_flashcards(),
                media_type="application/x-ndjson"
            )
        except Exception as e:
            print(f"ERROR generating flashcards from DB: {str(e)}")
            raise HTTPException(status_code=500, detail=f"Failed to generate flashcards: {str(e)}")

    # Get current agent for this conversation or default to GRE_agent
    current_agent = conversation_agents.get(conversation_id, GRE_agent)

    # Convert string input to TResponseInputItem format
    inputs: List[TResponseInputItem] = [{"content": message, "role": "user"}]

    try:
        with trace(f"Chat interaction {conversation_id}", group_id=conversation_id):
            result = Runner.run_streamed(
                starting_agent=current_agent,
                input=inputs,
                session=In_session,
                run_config=config
            )

            # Enhanced stream handler that tracks the last agent
            stream_handler = StreamHandler(result, conversation_id, conversation_agents)
            
            async def stream_with_id():
                # Send conversation ID first
                yield json.dumps({
                    "type": "conversation_init",
                    "conversation_id": conversation_id
                }) + "\n"
                
                # Then stream the actual content
                async for chunk in stream_handler.stream_events():
                    yield chunk
                
                # Send final event with last agent info (optional, for debugging)
                try:
                    last_agent_name = result.last_agent.name if hasattr(result.last_agent, 'name') else "unknown"
                    yield json.dumps({
                        "type": "conversation_complete",
                        "last_agent": last_agent_name
                    }) + "\n"
                except:
                    pass

            return StreamingResponse(
                stream_with_id(),
                media_type="application/x-ndjson"
            )
    except Exception as e:
        print(f"ERROR in chat endpoint: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)