const express = require("express");

const app = express();
const PORT = 3000;

// Middleware to parse incoming JSON request bodies
app.use(express.json());

// Enable CORS for local development (allowing communication with your front-end)
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Root check route
app.get("/", (req, res) => {
    res.send("PlaceBack backend is running!");
});

// Login API endpoint
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    // Basic validation check
    if (!username || !password) {
        return res.status(400).json({ 
            success: false, 
            message: "Username and password are required." 
        });
    }

    // Mock successful authentication response (replace with database logic later)
    return res.status(200).json({
        success: true,
        message: "Login successful",
        token: "mock-jwt-token-xyz123",
        username: username
    });
});

// Logout API endpoint
app.post("/api/logout", (req, res) => {
    // Handle session cleanup or token invalidation here if necessary
    return res.status(200).json({
        success: true,
        message: "Logged out successfully"
    });
});

app.listen(PORT, () => {
    console.log(`PlaceBack backend running at http://localhost:${PORT}`);
});