// ---------------- IMPORTS ----------------
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

// ---------------- APP SETUP ----------------
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

const PORT = 5005;

app.use(express.json());
app.use(cors());

// ---------------- MONGODB CONNECTION ----------------
mongoose
  .connect(
    "mongodb+srv://tamil:tamil@cluster0.lxk1iio.mongodb.net/trackingSystem?retryWrites=true&w=majority&appName=Cluster0",
    { useNewUrlParser: true, useUnifiedTopology: true }
  )
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Connection Error:", err));

// ---------------- SCHEMAS ----------------
const personSchema = new mongoose.Schema({
  name: String,
  deviceID: String,
  room: String,
  status: { type: String, default: "Offline" },
  lastSeen: { type: Date, default: Date.now },
});

const roomSchema = new mongoose.Schema({
  name: String,
  deviceID: String,
});

const Person = mongoose.model("Person", personSchema);
const Room = mongoose.model("Room", roomSchema);

// ---------------- ROUTES ----------------

// 📍 Update Location (from ESP32)
app.post("/api/updateLocation", async (req, res) => {
  try {
    const { personName, deviceID, roomName } = req.body;
    if (!personName || !deviceID || !roomName)
      return res
        .status(400)
        .json({ success: false, message: "Missing required fields" });

    // Find or create person
    let person = await Person.findOne({ deviceID });
    if (!person)
      person = new Person({ name: personName, deviceID, room: roomName });

    person.room = roomName;
    person.status = "Online";
    person.lastSeen = new Date();
    await person.save();

    // Emit live data
    const persons = await Person.find();
    io.emit("updatePersons", persons);

    console.log(`📡 ${personName} is near ${roomName}`);
    res.json({ success: true, message: "Location updated successfully" });
  } catch (error) {
    console.error("❌ Update Error:", error.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// 🧾 Get All Persons
app.get("/api/persons", async (req, res) => {
  const persons = await Person.find();
  res.json(persons);
});

// 🏠 Get All Rooms
app.get("/api/rooms", async (req, res) => {
  const rooms = await Room.find();
  res.json(rooms);
});

// ➕ Add Room
app.post("/api/addRoom", async (req, res) => {
  try {
    const { name, deviceID } = req.body;
    if (!name || !deviceID)
      return res
        .status(400)
        .json({ success: false, message: "Name and DeviceID required" });

    const existing = await Room.findOne({ deviceID });
    if (existing)
      return res
        .status(400)
        .json({ success: false, message: "Room already exists" });

    const newRoom = new Room({ name, deviceID });
    await newRoom.save();

    console.log(`🏠 Room Added: ${name}`);
    res.json({ success: true, message: "Room added successfully" });
  } catch (error) {
    console.error("❌ Room Add Error:", error.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------------- AUTO OFFLINE CHECK ----------------
setInterval(async () => {
  try {
    const TIMEOUT = 20000; // 20s timeout
    const now = Date.now();
    const persons = await Person.find();

    let updated = false;
    for (let p of persons) {
      if (now - p.lastSeen.getTime() > TIMEOUT && p.status !== "Offline") {
        p.status = "Offline";
        await p.save();
        updated = true;
        console.log(`⚠️ ${p.name} marked Offline`);
      }
    }

    if (updated) {
      const updatedPersons = await Person.find();
      io.emit("updatePersons", updatedPersons);
    }
  } catch (error) {
    console.error("❌ Auto Offline Error:", error.message);
  }
}, 5000);

// ---------------- SOCKET.IO ----------------
io.on("connection", (socket) => {
  console.log("🟢 Frontend connected via Socket.IO");
  Person.find().then((persons) => socket.emit("updatePersons", persons));

  socket.on("disconnect", () => console.log("🔴 Frontend disconnected"));
});

// ---------------- SERVER START ----------------
server.listen(PORT, () =>
  console.log(`🚀 Tracking Server running on port ${PORT}`)
);
