from fastapi import FastAPI, File, UploadFile, Form, Request, HTTPException, Depends
from fastapi.templating import Jinja2Templates
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from starlette.middleware.sessions import SessionMiddleware
from fastapi.staticfiles import StaticFiles

import base64
import requests
import io
from PIL import Image
from dotenv import load_dotenv
import os
import logging

# DB imports
from sqlalchemy import Column, Integer, String, create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# ------------------- CONFIG -------------------
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

load_dotenv()

# ✅ CREATE APP FIRST
app = FastAPI()

# ✅ STATIC FILES (FIXED)
app.mount("/static", StaticFiles(directory="static"), name="static")

# ✅ SESSION
app.add_middleware(SessionMiddleware, secret_key="secret123")

templates = Jinja2Templates(directory="templates")

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

if not GROQ_API_KEY:
    raise ValueError("GROQ_API_KEY is not set in the .env file")

# ------------------- DATABASE -------------------
DATABASE_URL = "sqlite:///./users.db"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True)
    password = Column(String)

Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ------------------- ROUTES -------------------

@app.get("/", response_class=HTMLResponse)
async def read_root(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})

@app.get("/chat", response_class=HTMLResponse)
async def chat_page(request: Request):
    if "user" not in request.session:
        return RedirectResponse(url="/")
    return templates.TemplateResponse("chat.html", {"request": request})

# ------------------- AUTH -------------------

@app.post("/signup")
async def signup(username: str = Form(...), password: str = Form(...), db=Depends(get_db)):
    
    existing_user = db.query(User).filter(User.username == username).first()
    if existing_user:
        return {"message": "User already exists"}

    new_user = User(username=username, password=password)
    db.add(new_user)
    db.commit()

    return {"message": "Signup successful"}

@app.post("/login")
async def login(request: Request, username: str = Form(...), password: str = Form(...), db=Depends(get_db)):
    
    user = db.query(User).filter(User.username == username, User.password == password).first()

    if user:
        request.session["user"] = username
        return {"message": "Login successful"}
    
    return {"message": "Invalid credentials"}

@app.get("/logout")
async def logout(request: Request):
    request.session.clear()
    return {"message": "Logged out"}

# ✅ GUEST LOGIN
@app.get("/guest")
async def guest_login(request: Request):
    request.session["user"] = "guest"
    return RedirectResponse(url="/chat")

# ------------------- MAIN AI FEATURE -------------------

@app.post("/upload_and_query")
async def upload_and_query(
    request: Request,
    image: UploadFile = File(...),
    query: str = Form(...),
    symptoms: str = Form("")
):
    try:
        # 🔒 LOGIN CHECK
        if "user" not in request.session:
            raise HTTPException(status_code=401, detail="Please login first")

        image_content = await image.read()

        if not image_content:
            raise HTTPException(status_code=400, detail="Empty file")

        if not image.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="Invalid file type")

        if len(image_content) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Image too large (max 5MB)")

        try:
            img = Image.open(io.BytesIO(image_content))
            img.verify()
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid image format: {str(e)}")

        encoded_image = base64.b64encode(image_content).decode("utf-8")
        mime_type = image.content_type or "image/jpeg"

        # ------------------- PROMPT -------------------
        messages = [
            {
                "role": "system",
                "content": (
                    "You are an AI medical image assistant. "
                    "Use clear paragraphs. All headings must be bold. "
                    "Leave spaces between sections."
                )
            },
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": f"""
User question: {query}
Symptoms: {symptoms}

Respond EXACTLY like this:

**Observations**

(2-3 lines)


**Possible Interpretation**

(explain)


**Treatment / Care Suggestions**

(paragraph)


**Precautionary Measures**

(paragraph)


**When to Consult a Doctor**

(paragraph)


**Disclaimer**

(short)


End with:
"If you have more symptoms or need further clarification, feel free to ask and I will help you."
"""
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:{mime_type};base64,{encoded_image}"
                        }
                    }
                ]
            }
        ]

        # ------------------- API CALL -------------------
        response = requests.post(
            GROQ_API_URL,
            json={
                "model": "meta-llama/llama-4-scout-17b-16e-instruct",
                "messages": messages,
                "max_tokens": 1000
            },
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json"
            },
            timeout=30
        )

        if response.status_code == 200:
            result = response.json()
            answer = result["choices"][0]["message"]["content"]
            return {"response": answer}
        else:
            return {"response": f"API Error: {response.status_code}"}

    except HTTPException as he:
        raise he
    except Exception as e:
        logger.error(str(e))
        raise HTTPException(status_code=500, detail="Something went wrong")

# ------------------- RUN -------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, port=8000)