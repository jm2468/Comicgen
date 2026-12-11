from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pymongo import MongoClient
import datetime

app = FastAPI()

# allow frontend requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# connect MongoDB
client = MongoClient("mongodb://localhost:27017")
db = client["comicgen"]
users_collection = db["users"]
sessions_collection = db["sessions"] # Added for saving comic states

# models
class SignupData(BaseModel):
    username: str
    email: str
    mobile: str
    password: str

class LoginData(BaseModel):
    username: str
    password: str

class ComicSessionData(BaseModel):
    username: str
    images: list
    captions: list
    story: str = ""
    panels: str = ""
    style: str = ""
    characters: list = []

class ComicHistoryItem(BaseModel):
    username: str
    date: str
    story: str
    panels: int
    style: str
    characters: list

class DeleteHistoryItem(BaseModel):
    username: str
    index: int

class ClearHistoryReq(BaseModel):
    username: str

class AccountUpdate(BaseModel):
    username: str
    full_name: str
    email: str
    bio: str
    favorite_genre: str

class ProfilePictureUpload(BaseModel):
    username: str
    profile_picture: str


@app.post("/signup")
def signup(data: SignupData):

    existing = users_collection.find_one({"email": data.email})
    if existing:
        return {"status": "error", "message": "User already exists"}

    users_collection.insert_one({
        "username": data.username,
        "email": data.email,
        "mobile": data.mobile,
        "password": data.password,
        "full_name": "",
        "profile_picture": "",
        "joined_date": datetime.datetime.now().strftime("%B %Y"),
        "account_type": "Hero",
        "bio": "Saving the world, one comic at a time.",
        "favorite_genre": "Superhero",
        "comics_created_count": 0,
        "history": []
    })

    return {"status": "success", "message": "Account created"}


@app.post("/login")
def login(data: LoginData):

    user = users_collection.find_one({
        "$or": [
            {"username": data.username},
            {"email": data.username}
        ],
        "password": data.password
    })

    if user:
        return {"status": "success"}
    else:
        return {"status": "error", "message": "Invalid login"}

@app.post("/save-session")
def save_session(data: ComicSessionData):
    # Upsert the user's latest comic session
    sessions_collection.update_one(
        {"username": data.username},
        {"$set": {
            "images": data.images, 
            "captions": data.captions,
            "story": data.story,
            "panels": data.panels,
            "style": data.style,
            "characters": data.characters
        }},
        upsert=True
    )
    return {"status": "success", "message": "Session saved to database"}

@app.get("/load-session/{username}")
def load_session(username: str):
    session = sessions_collection.find_one({"username": username}, {"_id": 0})
    if session:
        return {"status": "success", "data": session}
    else:
        return {"status": "error", "message": "No active session found"}

@app.post("/save-history")
def save_history(data: ComicHistoryItem):
    # Retrieve user's current history or create new
    user_record = users_collection.find_one({"username": data.username})
    if not user_record:
         return {"status": "error", "message": "User not found"}
    
    new_history_item = {
        "date": data.date,
        "story": data.story,
        "panels": data.panels,
        "style": data.style,
        "characters": data.characters
    }
    
    # Push to a history array inside the user's document
    users_collection.update_one(
        {"username": data.username},
        {"$push": {
            "history": {
                "$each": [new_history_item],
                "$position": 0 # Insert at beginning
            }
        }}
    )
    return {"status": "success", "message": "Added to history"}

@app.get("/load-history/{username}")
def load_history(username: str):
    user_record = users_collection.find_one({"username": username}, {"_id": 0, "history": 1})
    if user_record and "history" in user_record:
        return {"status": "success", "data": user_record["history"]}
    else:
        # Return empty list if no history yet
        return {"status": "success", "data": []}

@app.post("/delete-history-item")
def delete_history_item(data: DeleteHistoryItem):
    # Retrieve current history to find exact element by index
    user_record = users_collection.find_one({"username": data.username})
    if user_record and "history" in user_record:
        current_history = user_record["history"]
        if 0 <= data.index < len(current_history):
            # Remove the specific element at index
            current_history.pop(data.index)
            # Override array in DB with popped array
            users_collection.update_one(
                {"username": data.username},
                {"$set": {"history": current_history}}
            )
            return {"status": "success", "message": "History item deleted"}
            
    return {"status": "error", "message": "Could not delete item"}

@app.post("/clear-history")
def clear_history(data: ClearHistoryReq):
    # Simply wipe the history array for the user
    users_collection.update_one(
        {"username": data.username},
        {"$set": {"history": []}}
    )
    return {"status": "success", "message": "All history cleared"}

@app.get("/api/account/{username}")
def get_account_details(username: str):
    user_record = users_collection.find_one({"username": username}, {"_id": 0, "password": 0})
    if user_record:
        # Fallbacks for existing users who didn't get these defaults on signup
        if "full_name" not in user_record: user_record["full_name"] = ""
        if "profile_picture" not in user_record: user_record["profile_picture"] = ""
        if "joined_date" not in user_record: user_record["joined_date"] = "March 2026"
        if "account_type" not in user_record: user_record["account_type"] = "Hero"
        if "bio" not in user_record: user_record["bio"] = "Saving the world, one comic at a time."
        if "favorite_genre" not in user_record: user_record["favorite_genre"] = "Superhero"
        
        # Calculate comics created based on history length
        comics_count = len(user_record.get("history", []))
        user_record["comics_created_count"] = comics_count
        
        return user_record
    return {"error": "User not found"}

@app.put("/api/account/update")
def update_account(data: AccountUpdate):
    users_collection.update_one(
        {"username": data.username},
        {"$set": {
            "full_name": data.full_name,
            "email": data.email,
            "bio": data.bio,
            "favorite_genre": data.favorite_genre
        }}
    )
    return {"status": "success", "message": "Profile updated successfully"}

@app.post("/api/account/upload-profile-picture")
def upload_profile_picture(data: ProfilePictureUpload):
    users_collection.update_one(
        {"username": data.username},
        {"$set": {"profile_picture": data.profile_picture}}
    )
    return {"status": "success", "message": "Profile picture updated successfully"}

@app.get("/api/account/comics/{username}")
def get_user_comics(username: str):
    user_record = users_collection.find_one({"username": username}, {"_id": 0, "history": 1})
    if user_record and "history" in user_record:
        return user_record["history"]
    return []