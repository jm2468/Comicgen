document.addEventListener('DOMContentLoaded', () => {

    // ------------------------------
    // --- COMIC GENERATOR SETUP ---
    // ------------------------------
    const storyInput = document.getElementById('storyInput');
    const charCountDisplay = document.getElementById('charCount');
    const comicForm = document.getElementById('comicForm');

    const charNameInput = document.getElementById('charName');
    const charRoleInput = document.getElementById('charRole');
    const charDescInput = document.getElementById('charDescription');
    const addCharacterBtn = document.getElementById('addCharacterBtn');
    const characterListDiv = document.getElementById('characterList');

    const outputContainer = document.getElementById('outputContainer');
    const emptyState = document.getElementById('emptyState');
    const loadingState = document.getElementById('loadingState');
    const comicGrid = document.getElementById('comicGrid');
    const generateBtn = document.getElementById('generateBtn');
    const downloadBtn = document.getElementById('downloadBtn');
    const playAllBtn = document.getElementById('playAllBtn');
    const refreshBtn = document.getElementById('refreshBtn');

    const COLAB_API_URL = "https://xavi-jubate-unproblematically.ngrok-free.dev/";

    let characters = [];

    if (storyInput) {
        storyInput.addEventListener('input', () => {
            charCountDisplay.textContent = storyInput.value.length;
        });

        // Check for history regeneration request
        const regenDataStr = sessionStorage.getItem('comicGenRegenerate');
        if (regenDataStr) {
            try {
                const regenData = JSON.parse(regenDataStr);

                // Populate Story
                storyInput.value = regenData.story || '';
                charCountDisplay.textContent = storyInput.value.length;

                // Populate Dropdowns
                if (document.getElementById('panelCount')) {
                    document.getElementById('panelCount').value = regenData.panels;
                }
                if (document.getElementById('artStyle')) {
                    document.getElementById('artStyle').value = regenData.style || 'Comic Book';
                }

                // Populate Characters
                if (regenData.characters && Array.isArray(regenData.characters)) {
                    characters = [...regenData.characters];
                    if (document.getElementById('characterList')) {
                        renderCharacters();
                    }
                }

                // Clear out standard regen data so normal refreshes don't keep reloading it
                sessionStorage.removeItem('comicGenRegenerate');

                // Optional: Scroll to bottom slightly or give a quick toast alert
                setTimeout(() => {
                    const sb = document.getElementById('generateBtn');
                    if (sb) sb.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 100);

            } catch (e) {
                console.error("Error parsing regeneration data", e);
            }
        }
        
        // Restore currently active session comic from MongoDB if logged in
        const user = sessionStorage.getItem('comicGenUser');
        if (user && !regenDataStr) {
            try {
                fetch(`http://127.0.0.1:8000/load-session/${user}`)
                    .then(res => res.json())
                    .then(data => {
                        if (data.status === "success" && data.data && data.data.images && data.data.images.length > 0) {
                            emptyState.classList.add("hidden");
                            comicGrid.classList.remove("hidden");
                            if (downloadBtn) downloadBtn.classList.remove("hidden");
                            if (playAllBtn) playAllBtn.classList.remove("hidden");
                            
                            // Load from DB
                            renderComicOutput({ images: data.data.images }, data.data.captions.join(". "), true);
                            
                            // Restore Inputs
                            if (data.data.story && storyInput) { 
                                storyInput.value = data.data.story; 
                                if (charCountDisplay) charCountDisplay.textContent = storyInput.value.length; 
                            }
                            if (data.data.panels && document.getElementById('panelCount')) document.getElementById('panelCount').value = data.data.panels;
                            if (data.data.style && document.getElementById('artStyle')) document.getElementById('artStyle').value = data.data.style;
                            if (data.data.characters && Array.isArray(data.data.characters)) {
                                characters = data.data.characters;
                                if (document.getElementById('characterList')) renderCharacters();
                            }
                        }
                    })
                    .catch(err => console.error("Could not load session from DB", err));
            } catch (e) {
                console.error("Error restoring DB session data", e);
            }
        }
    }

    if (addCharacterBtn) {
        addCharacterBtn.addEventListener('click', () => {
            const name = charNameInput.value.trim();
            const role = charRoleInput.value;
            const description = charDescInput.value.trim();

            if (!name) {
                alert("Enter character name");
                return;
            }

            characters.push({ name, role, description });
            renderCharacters();
            charNameInput.value = "";
            charDescInput.value = "";
        });
    }

    if (comicForm) {
        comicForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const story = storyInput.value.trim();
            const panels = parseInt(document.getElementById('panelCount').value);
            const style = document.getElementById('artStyle').value;

            if (!story) {
                alert("Write a story first");
                return;
            }

            const basePrompt = `comic book panel, ${style} style`;

            // Split the story by sentences (or approximate full phrases) to create panel descriptions
            // A simple heuristic is to assume 1 sentence = 1 panel if enough exist, otherwise duplicate the scene
            const sentences = (story.match(/[^.!?]+[.!?]+/g) || [story]).map(s => s.trim()).filter(Boolean);
            if (sentences.length === 0 && story) sentences.push(story.trim());
            
            const panelsArray = [];
            for (let i = 0; i < panels; i++) {
                // Determine what text fits this panel. Loop text if there are more panels than sentences.
                const sceneText = sentences[i % sentences.length]; 
                panelsArray.push(`${basePrompt}. Scene: ${sceneText}. comic illustration`);
            }

            setLoadingState(true);

            try {
                const response = await fetch(COLAB_API_URL, {
                    method: "POST",
                    headers: { 
                        "Content-Type": "application/json",
                        "ngrok-skip-browser-warning": "69420"
                    },
                    body: JSON.stringify({
                        panels: panelsArray,
                        character_settings: characters.map(c => `${c.name}, ${c.role}, ${c.description}`).join("; ")
                    })
                });

                if (!response.ok) throw new Error("Server error");

                const data = await response.json();
                renderComicOutput(data, story);
                saveToHistory(story, panels, style, characters);

            } catch (err) {
                console.error("Backend connection error details:", err);
                alert(`Backend connection failed: ${err.message}. Check browser console for more details.`);
                simulateMockComic(panels, story);
                saveToHistory(story, panels, style, characters);

            } finally {
                setLoadingState(false);
            }
        });
    }

    function renderCharacters() {
        characterListDiv.innerHTML = "";
        characters.forEach((char, index) => {
            const card = document.createElement("div");
            card.className = "character-card";
            card.innerHTML = `
                <div class="char-info">
                    <div class="char-name-role">
                        <span class="char-name">${char.name}</span>
                        <span class="char-role">${char.role}</span>
                    </div>
                    <span class="char-desc">${char.description}</span>
                </div>
                <button class="btn-remove" data-index="${index}">✕</button>
            `;
            characterListDiv.appendChild(card);
        });

        document.querySelectorAll(".btn-remove").forEach(btn => {
            btn.addEventListener("click", e => {
                const index = e.target.dataset.index;
                characters.splice(index, 1);
                renderCharacters();
            });
        });
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            emptyState.classList.add("hidden");
            comicGrid.classList.add("hidden");
            loadingState.classList.remove("hidden");
            if (downloadBtn) downloadBtn.classList.add("hidden");
            if (playAllBtn) playAllBtn.classList.add("hidden");
            generateBtn.disabled = true;
        } else {
            loadingState.classList.add("hidden");
            comicGrid.classList.remove("hidden");
            generateBtn.disabled = false;
        }
    }

    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
             // 1. Reset text inputs and dropdowns
             if (storyInput) {
                 storyInput.value = '';
                 if (charCountDisplay) charCountDisplay.textContent = '0';
             }
             if (document.getElementById('panelCount')) document.getElementById('panelCount').value = '6';
             if (document.getElementById('artStyle')) document.getElementById('artStyle').value = 'Comic Book';
             
             // 2. Clear characters array and DOM
             characters = [];
             if (characterListDiv) characterListDiv.innerHTML = '';
             if (charNameInput) charNameInput.value = '';
             if (charDescInput) charDescInput.value = '';

             // 3. Clear generated output gallery 
             comicGrid.innerHTML = '';
             if (downloadBtn) downloadBtn.classList.add("hidden");
             if (playAllBtn) playAllBtn.classList.add("hidden");
             emptyState.classList.remove("hidden");
             window.latestComicData = null;

             // 4. Overwrite DB session with empties so it doesn't instantly reload the old comic on refresh
             const user = sessionStorage.getItem('comicGenUser');
             if (user) {
                 fetch("http://127.0.0.1:8000/save-session", {
                     method: "POST",
                     headers: { "Content-Type": "application/json" },
                     body: JSON.stringify({
                         username: user,
                         images: [],
                         captions: [],
                         story: "",
                         panels: "6",
                         style: "Comic Book",
                         characters: []
                     })
                 }).catch(err => console.error("Failed to clear session in DB", err));
             }
        });
    }

    function renderComicOutput(data, storyText = "", isRestore = false) {
        comicGrid.innerHTML = "";
        if (!data.images || data.images.length === 0) {
            comicGrid.innerHTML = "<p>No images returned</p>";
            if (downloadBtn) downloadBtn.classList.add("hidden");
            if (playAllBtn) playAllBtn.classList.add("hidden");
            return;
        }
        if (downloadBtn) downloadBtn.classList.remove("hidden");
        if (playAllBtn) playAllBtn.classList.remove("hidden");

        const sentences = (storyText.match(/[^.!?]+[.!?]+/g) || [storyText]).map(s => s.trim()).filter(Boolean);
        if (sentences.length === 0 && storyText) sentences.push(storyText.trim());

        const numPanels = data.images.length;
        const textChunks = Array(numPanels).fill("");
        sentences.forEach((sentence, index) => {
            const chunkIndex = Math.min(index, numPanels - 1);
            textChunks[chunkIndex] += (textChunks[chunkIndex] ? " " : "") + sentence;
        });

        window.latestComicData = { images: data.images, captions: textChunks };
        
        // Save to MongoDB if user is logged in, but not if we are just restoring the session on page load
        const user = sessionStorage.getItem('comicGenUser');
        if (user && !isRestore) {
            fetch("http://127.0.0.1:8000/save-session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: user,
                    images: data.images,
                    captions: textChunks,
                    story: document.getElementById('storyInput') ? document.getElementById('storyInput').value : "",
                    panels: document.getElementById('panelCount') ? document.getElementById('panelCount').value : "4",
                    style: document.getElementById('artStyle') ? document.getElementById('artStyle').value : "Comic Book",
                    characters: typeof characters !== 'undefined' ? characters : []
                })
            }).catch(err => console.error("Failed to save session to DB", err));
        }

        data.images.forEach((imgData, i) => {
            const panel = document.createElement("div");
            panel.className = "comic-panel";
            const img = document.createElement("img");
            img.src = imgData.startsWith("http") ? imgData : "data:image/png;base64," + imgData;
            panel.appendChild(img);

            const captionText = textChunks[i] || "";
            if (captionText) {
                const captionDiv = document.createElement("div");
                captionDiv.className = "comic-caption";
                const textSpan = document.createElement("span");
                textSpan.textContent = captionText;
                captionDiv.appendChild(textSpan);

                panel.appendChild(captionDiv);
            }

            comicGrid.appendChild(panel);
        });
    }

    function simulateMockComic(count, storyText = "") {
        const data = { images: [] };
        for (let i = 0; i < count; i++) {
            data.images.push(`https://picsum.photos/seed/${Math.random()}/400`);
        }
        renderComicOutput(data, storyText);
    }

    async function saveToHistory(storyText, panelsCount, artStyle, currentChars) {
        const user = sessionStorage.getItem('comicGenUser');
        if (!user) return; // Don't save history if not logged in
        
        try {
            const newItem = {
                username: user,
                date: new Date().toLocaleDateString(),
                story: storyText,
                panels: panelsCount,
                style: artStyle,
                characters: [...currentChars]
            };
            
            await fetch("http://127.0.0.1:8000/save-history", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newItem)
            });
            
        } catch (e) {
            console.error("Failed to save history to DB", e);
        }
    }

    // ------------------------------
    // --- DOWNLOAD COMIC FEATURE ---
    // ------------------------------
    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            if (!window.latestComicData || !window.latestComicData.images || window.latestComicData.images.length === 0) {
                alert("No comic available to download yet!");
                return;
            }

            const images = window.latestComicData.images;
            const captions = window.latestComicData.captions || [];

            // Create an offscreen canvas
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            // Standardizing dimensions per panel (Image + Caption area)
            const imgWidth = 512;
            const imgHeight = 512;
            const captionHeight = 60;
            const panelHeight = imgHeight + captionHeight;
            const padding = 20;

            // Total canvas size
            canvas.width = imgWidth + (padding * 2);
            canvas.height = (panelHeight * images.length) + (padding * (images.length + 1));

            // Fill background (Comic White)
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Function to load image from base64/url
            const loadImage = (src) => {
                return new Promise((resolve, reject) => {
                    const img = new Image();
                    img.crossOrigin = "Anonymous"; // In case of external URLs
                    img.onload = () => resolve(img);
                    img.onerror = reject;
                    img.src = src.startsWith("http") ? src : "data:image/png;base64," + src;
                });
            };

            // Process all images sequentially
            const drawComic = async () => {
                try {
                    downloadBtn.disabled = true;
                    // Provide visual feedback
                    const originalText = downloadBtn.innerHTML;
                    downloadBtn.innerHTML = "Generating...";

                    for (let i = 0; i < images.length; i++) {
                        const img = await loadImage(images[i]);
                        const yOffset = padding + (i * (panelHeight + padding));

                        // Draw image border
                        ctx.fillStyle = "#111111"; // Border color
                        ctx.fillRect(padding - 4, yOffset - 4, imgWidth + 8, imgHeight + 8);

                        // Draw Image
                        ctx.drawImage(img, padding, yOffset, imgWidth, imgHeight);

                        // Draw Caption background & border
                        const captionY = yOffset + imgHeight;
                        ctx.fillRect(padding - 4, captionY - 4, imgWidth + 8, captionHeight + 8);
                        ctx.fillStyle = "#ffffff";
                        ctx.fillRect(padding, captionY, imgWidth, captionHeight);

                        // Draw Caption Text
                        if (captions[i]) {
                            ctx.fillStyle = "#111111";
                            ctx.font = "bold 16px Inter, sans-serif";
                            ctx.textAlign = "center";
                            ctx.textBaseline = "middle";

                            // Simple text wrapping (just truncates if too long for this simple implementation)
                            let text = captions[i];
                            if (text.length > 55) {
                                text = text.substring(0, 52) + "...";
                            }

                            ctx.fillText(text, canvas.width / 2, captionY + (captionHeight / 2));
                        }
                    }

                    // Trigger Download
                    const dataUrl = canvas.toDataURL("image/png");
                    const link = document.createElement('a');
                    link.download = `ComicGen_${Date.now()}.png`;
                    link.href = dataUrl;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);

                    // Restore button
                    downloadBtn.innerHTML = originalText;
                    downloadBtn.disabled = false;

                } catch (error) {
                    console.error("Error generating download", error);
                    alert("Failed to generate download image.");
                    downloadBtn.disabled = false;
                }
            };

            drawComic();
        });
    }

    // ------------------------------
    // --- PLAY ALL AUDIO FEATURE ---
    // ------------------------------
    if (playAllBtn) {
        // Preload voices to prevent delay
        window.speechSynthesis.onvoiceschanged = () => {
            window.speechSynthesis.getVoices();
        };

        playAllBtn.addEventListener('click', () => {
            if (!window.latestComicData || !window.latestComicData.captions || window.latestComicData.captions.length === 0) {
                alert("No story to play!");
                return;
            }

            // Cancel any ongoing speech
            window.speechSynthesis.cancel();

            const allText = window.latestComicData.captions.filter(Boolean).join(". ");
            const utterance = new SpeechSynthesisUtterance(allText);

            // Attempt to find an Indian English male voice (closest to Sachin Tendulkar profile)
            const voices = window.speechSynthesis.getVoices();
            let selectedVoice = voices.find(v => v.lang.includes('en-IN') && v.name.toLowerCase().includes('male'));
            
            // Fallback to any Indian English voice if Male specifically isn't labeled
            if (!selectedVoice) {
                selectedVoice = voices.find(v => v.lang.includes('en-IN'));
            }

            if (selectedVoice) {
                utterance.voice = selectedVoice;
            } else {
                utterance.lang = 'en-IN'; // Force locale fallback if specific voice isn't defined
            }

            // Medium pace for easy listening
            utterance.rate = 0.85; 
            utterance.pitch = 1.0; 

            window.speechSynthesis.speak(utterance);
        });
    }

    // ------------------------------
    // --- LOGIN & SIGNUP FIXED ---
    // ------------------------------

    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');

    // --- PASSWORD VISIBILITY TOGGLE ---
    const setupPasswordToggle = (btnId, inputId) => {
        const btn = document.getElementById(btnId);
        const input = document.getElementById(inputId);
        if (btn && input) {
            btn.addEventListener('click', () => {
                const isPassword = input.getAttribute('type') === 'password';
                input.setAttribute('type', isPassword ? 'text' : 'password');
                if (isPassword) {
                    btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-eye-off"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
                } else {
                    btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-eye"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
                }
            });
        }
    };

    // Login page
    setupPasswordToggle('togglePasswordBtn', 'loginPassword');
    // Signup page
    setupPasswordToggle('toggleSignupPasswordBtn', 'signupPassword');
    setupPasswordToggle('toggleConfirmPasswordBtn', 'confirmPassword');

    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {

            e.preventDefault();

            const username = document.getElementById('signupUsername').value;
            const email = document.getElementById('signupEmail').value;
            const mobile = document.getElementById('signupMobile').value;
            const password = document.getElementById('signupPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;

            if (password !== confirmPassword) {
                alert("Passwords do not match!");
                return;
            }

            const specialCharPattern = /[!@#$%^&*]/;
            if (!specialCharPattern.test(password)) {
                alert("Password must contain at least one special character (!@#$%^&*)");
                return;
            }

            try {

                const response = await fetch("http://127.0.0.1:8000/signup", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        username: username,
                        email: email,
                        mobile: mobile,
                        password: password
                    })
                });

                const data = await response.json();

                if (data.status === "success") {
                    alert("Signup successful!");
                    window.location.href = "login.html";
                } else {
                    alert(data.message || "Signup failed");
                }

            } catch (err) {
                console.error(err);
                alert("Cannot connect to backend");
            }

        });
    }

    if (loginForm) {

        loginForm.addEventListener('submit', async (e) => {

            e.preventDefault();

            const username = document.getElementById('loginUsername').value;
            const password = document.getElementById('loginPassword').value;

            try {

                const response = await fetch("http://127.0.0.1:8000/login", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        username: username,
                        password: password
                    })
                });

                const data = await response.json();

                if (data.status === "success") {

                    sessionStorage.setItem("comicGenUser", username);

                    alert("Login successful!");
                    window.location.href = "index.html";

                } else {

                    alert(data.message || "Invalid login");

                }

            } catch (err) {

                console.error(err);
                alert("Cannot connect to backend");

            }

        });

    }

});