# ComicGen (Text-to-Comic Generator)

AI-powered Text-to-Comic Generator that turns written stories and character descriptions into multi-panel illustrated comic panels using Stable Diffusion, FastAPI, MongoDB, and JavaScript, with captions, PNG export, and text-to-speech narration.

## Features

- **Story & Character Builder** (`index.html`): Write a story prompt (up to 2,000 characters), add custom characters (Hero, Villain, or Side Character) with descriptions, and choose panel count (`1`–`12`) and art style (`Comic Book`, `Manga`, `Cartoon`, `Realistic`).
- **AI Panel Generation & Fallback** (`app.js`): Sends panel prompts to a configurable Colab/ngrok Stable Diffusion endpoint (`COLAB_API_URL`), with automatic placeholder fallback if the remote generation server is unreachable.
- **Comic Export & Audio Narration**: Download the generated comic strip as a combined PNG image via HTML5 Canvas, or listen to panel captions read aloud using the Web Speech API (`Play All Audio`).
- **User Accounts & Profiles** (`signup.html`, `login.html`, `account.html`): Sign up, log in, update profile details (full name, email, bio, favorite genre), and upload a profile picture.
- **Session & History Persistence** (`history.html`, `main.py`): Saves the active comic session and past comic generation metadata in MongoDB, with support for regenerating, deleting individual entries, or clearing history.

## Project Structure

```text
jmcomics/
├── index.html        # Main comic generator page
├── history.html      # Saved comic generation history
├── account.html      # User profile and account settings
├── login.html        # User login page
├── signup.html       # User registration page
├── about.html        # About ComicGen
├── app.js            # Frontend logic, API integration, PNG export, speech synthesis
├── style.css         # Comic-themed styling
├── main.py           # FastAPI backend & MongoDB endpoints
└── requirements.txt  # Python backend dependencies
```

## Prerequisites

- **Python 3.10+**
- **MongoDB** running locally on `mongodb://localhost:27017` (database: `comicgen`, collections: `users`, `sessions`)
- *(Optional)* A running Google Colab / ngrok image generation API endpoint configured in `COLAB_API_URL` inside `app.js`

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/jm2468/Comicgen.git
   cd Comicgen
   ```

2. **Create and activate a virtual environment**
   ```bash
   python -m venv .venv
   # Windows (PowerShell)
   .\.venv\Scripts\Activate.ps1
   # macOS / Linux
   source .venv/bin/activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Start MongoDB**
   Ensure MongoDB is running at `mongodb://localhost:27017`.

5. **Run the FastAPI backend**
   ```bash
   uvicorn main:app --reload
   ```
   The API server will start at `http://127.0.0.1:8000` (interactive docs at `http://127.0.0.1:8000/docs`).

6. **Open the frontend**
   Open `index.html` in your browser (or serve the folder with a static server, e.g. `python -m http.server 5500` or VS Code Live Server).

## Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/signup` | Register a new user |
| `POST` | `/login` | Authenticate an existing user |
| `POST` | `/save-session` | Upsert the user's active comic session |
| `GET` | `/load-session/{username}` | Load the user's saved comic session |
| `POST` | `/save-history` | Add a comic entry to user history |
| `GET` | `/load-history/{username}` | Retrieve user comic history |
| `POST` | `/delete-history-item` | Remove a history entry by index |
| `POST` | `/clear-history` | Clear all history for a user |
| `GET` | `/api/account/{username}` | Fetch user profile details |
| `PUT` | `/api/account/update` | Update profile details |
| `POST` | `/api/account/upload-profile-picture` | Update user profile picture |
| `GET` | `/api/account/comics/{username}` | Fetch comics from user history |

## Configuration Note

In `app.js`, update `COLAB_API_URL` to point to your active comic panel generation endpoint before deploying or running image generation remotely.
