let chats = JSON.parse(localStorage.getItem("chats")) || [];
let currentChat = [];
let recognition = null;
let isListening = false;

// Load only what exists on the current page
window.onload = function () {
    if (document.getElementById("history")) {
        renderHistory();
    }
};

// ---------------- AUTH ----------------

async function login() {
    try {
        const usernameEl = document.getElementById("username");
        const passwordEl = document.getElementById("password");

        if (!usernameEl || !passwordEl) return;

        const username = usernameEl.value.trim();
        const password = passwordEl.value.trim();

        if (!username || !password) {
            alert("Please enter username and password");
            return;
        }

        const form = new FormData();
        form.append("username", username);
        form.append("password", password);

        const res = await fetch("/login", {
            method: "POST",
            body: form
        });

        const data = await res.json();

        if (data.message === "Login successful") {
            window.location.href = "/chat";
        } else {
            alert(data.message || "Login failed");
        }
    } catch (error) {
        console.error("Login error:", error);
        alert("Something went wrong during login.");
    }
}

async function signup() {
    try {
        const usernameEl = document.getElementById("username");
        const passwordEl = document.getElementById("password");

        if (!usernameEl || !passwordEl) return;

        const username = usernameEl.value.trim();
        const password = passwordEl.value.trim();

        if (!username || !password) {
            alert("Please enter username and password");
            return;
        }

        const form = new FormData();
        form.append("username", username);
        form.append("password", password);

        const res = await fetch("/signup", {
            method: "POST",
            body: form
        });

        const data = await res.json();
        alert(data.message || "Signup response received");
    } catch (error) {
        console.error("Signup error:", error);
        alert("Something went wrong during signup.");
    }
}

function guestLogin() {
    window.location.href = "/guest";
}

async function logout() {
    try {
        await fetch("/logout");
        window.location.href = "/";
    } catch (error) {
        console.error("Logout error:", error);
        alert("Something went wrong during logout.");
    }
}

// ---------------- IMAGE ----------------

function previewImage(event) {
    const preview = document.getElementById("preview");
    const file = event?.target?.files?.[0];

    if (!preview || !file) return;

    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";
}

// ---------------- VOICE RECOGNITION ----------------

function startVoiceInput() {
    const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert("Voice recognition is not supported in this browser.");
        return;
    }

    const queryEl = document.getElementById("query");
    if (!queryEl) return;

    if (!recognition) {
        recognition = new SpeechRecognition();
        recognition.lang = "en-IN";
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = function () {
            isListening = true;
            const voiceBtn = document.getElementById("voiceBtn");
            if (voiceBtn) voiceBtn.innerText = "🎙️ Listening...";
            console.log("Voice recognition started");
        };

        recognition.onresult = function (event) {
            let transcript = "";

            for (let i = event.resultIndex; i < event.results.length; i++) {
                transcript += event.results[i][0].transcript;
            }

            queryEl.value = transcript.trim();
        };

        recognition.onerror = function (event) {
            console.error("Speech recognition error:", event.error);
            alert("Voice recognition error: " + event.error);
        };

        recognition.onend = function () {
            isListening = false;
            const voiceBtn = document.getElementById("voiceBtn");
            if (voiceBtn) voiceBtn.innerText = "🎤 Speak";
            console.log("Voice recognition ended");
        };
    }

    if (!isListening) {
        recognition.start();
    } else {
        recognition.stop();
    }
}

// ---------------- CHAT HISTORY ----------------

function saveChat() {
    if (currentChat.length > 0) {
        chats.push([...currentChat]);
        localStorage.setItem("chats", JSON.stringify(chats));
        renderHistory();
    }
}

function renderHistory() {
    const historyDiv = document.getElementById("history");
    if (!historyDiv) return;

    historyDiv.innerHTML = "";

    chats.forEach((chat, index) => {
        const btn = document.createElement("button");
        btn.innerText = chat[0]?.question || `Chat ${index + 1}`;
        btn.type = "button";
        btn.onclick = () => loadChat(index);
        historyDiv.appendChild(btn);
    });
}

function loadChat(index) {
    const messages = document.getElementById("messages");
    if (!messages) return;

    messages.innerHTML = "";
    currentChat = [...chats[index]];

    currentChat.forEach(item => {
        messages.innerHTML += `<div class="user-msg">${escapeHtml(item.question)}</div>`;
        messages.innerHTML += `<div class="bot-msg">${formatResponse(item.answer)}</div>`;
    });

    const queryEl = document.getElementById("query");
    const symptomsEl = document.getElementById("symptoms");
    const imageInputEl = document.getElementById("imageInput");
    const previewEl = document.getElementById("preview");

    if (queryEl) queryEl.value = "";
    if (symptomsEl) symptomsEl.value = "";
    if (imageInputEl) imageInputEl.value = "";
    if (previewEl) {
        previewEl.src = "";
        previewEl.style.display = "none";
    }
}

function newChat() {
    saveChat();
    currentChat = [];

    const messagesEl = document.getElementById("messages");
    const queryEl = document.getElementById("query");
    const symptomsEl = document.getElementById("symptoms");
    const imageInputEl = document.getElementById("imageInput");
    const previewEl = document.getElementById("preview");

    if (messagesEl) messagesEl.innerHTML = "";
    if (queryEl) queryEl.value = "";
    if (symptomsEl) symptomsEl.value = "";
    if (imageInputEl) imageInputEl.value = "";
    if (previewEl) {
        previewEl.src = "";
        previewEl.style.display = "none";
    }
}

// ---------------- RESPONSE FORMATTING ----------------

function formatResponse(text) {
    if (!text) return "";

    return escapeHtml(text)
        .replace(/\*\*(.*?)\*\*/g, "<div class='section-title'>$1</div>")
        .replace(/\n\n/g, "<br><br>")
        .replace(/\n/g, "<br>");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

// ---------------- SUGGESTED QUESTIONS ----------------

function fillQuestion(text) {
    const queryEl = document.getElementById("query");
    if (queryEl) queryEl.value = text;
}

// ---------------- SEND QUERY ----------------

async function sendQuery() {
    try {
        const queryEl = document.getElementById("query");
        const imageInputEl = document.getElementById("imageInput");
        const symptomsEl = document.getElementById("symptoms");
        const messagesEl = document.getElementById("messages");

        if (!queryEl || !imageInputEl || !messagesEl) return;

        const query = queryEl.value.trim();
        const file = imageInputEl.files[0];
        const symptoms = symptomsEl ? symptomsEl.value.trim() : "";

        if (!file) {
            alert("Please upload an image!");
            return;
        }

        if (!query) {
            alert("Please enter your question!");
            return;
        }

        const form = new FormData();
        form.append("image", file);
        form.append("query", query);
        form.append("symptoms", symptoms);

        messagesEl.innerHTML += `<div class="user-msg">${escapeHtml(query)}</div>`;
        messagesEl.innerHTML += `<div class="bot-msg" id="tempLoadingMsg">Analyzing...</div>`;

        const res = await fetch("/upload_and_query", {
            method: "POST",
            body: form
        });

        const data = await res.json();

        const tempLoadingMsg = document.getElementById("tempLoadingMsg");
        if (tempLoadingMsg) tempLoadingMsg.remove();

        if (data.response) {
            messagesEl.innerHTML += `<div class="bot-msg">${formatResponse(data.response)}</div>`;

            currentChat.push({
                question: query,
                answer: data.response
            });
        } else {
            messagesEl.innerHTML += `<div class="bot-msg">Error: ${escapeHtml(data.detail || "Something went wrong")}</div>`;
        }

        messagesEl.scrollTop = messagesEl.scrollHeight;
    } catch (error) {
        console.error("Send query error:", error);

        const messagesEl = document.getElementById("messages");
        const tempLoadingMsg = document.getElementById("tempLoadingMsg");

        if (tempLoadingMsg) tempLoadingMsg.remove();

        if (messagesEl) {
            messagesEl.innerHTML += `<div class="bot-msg">Something broke. Please try again.</div>`;
        }

        alert("Something broke. Check console.");
    }
}