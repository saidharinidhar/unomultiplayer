const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const rooms = new Map();

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const COLORS = ["red", "yellow", "green", "blue"];
const makeId = () => String(10000 + Math.floor(Math.random() * 90000));
const makeCard = (color, value) => ({ id: crypto.randomUUID(), color, value });

function createDeck() {
  const deck = [];
  for (const color of COLORS) {
    deck.push(makeCard(color, "0"));
    for (let n = 1; n <= 9; n++) {
      deck.push(makeCard(color, String(n)), makeCard(color, String(n)));
    }
    for (const value of ["Skip", "Reverse", "Draw Two"]) {
      deck.push(makeCard(color, value), makeCard(color, value));
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push(makeCard("wild", "Wild"), makeCard("wild", "Wild Draw Four"));
  }
  return shuffle(deck);
}
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}
function draw(room, player, count = 1) {
  for (let i = 0; i < count; i++) {
    if (!room.deck.length) {
      if (room.discard.length <= 1) break;
      const top = room.discard.pop();
      room.deck = shuffle(room.discard.splice(0));
      room.discard = [top];
    }
    if (room.deck.length) player.hand.push(room.deck.pop());
  }
}
function currentPlayer(room) { return room.players[room.turn]; }
function nextTurn(room, steps = 1) {
  room.turn = (room.turn + steps * room.direction + room.players.length * 10) % room.players.length;
}
function publicState(room, socketId) {
  const top = room.discard[room.discard.length - 1];
  return {
    id: room.id,
    status: room.status,
    players: room.players.map((p, i) => ({
      id: p.id, name: p.name, count: p.hand.length,
      isYou: p.id === socketId, isTurn: room.status === "playing" && i === room.turn
    })),
    hand: room.players.find(p => p.id === socketId)?.hand || [],
    topCard: top ? { color: room.activeColor || top.color, value: top.value } : null,
    direction: room.direction,
    turn: room.turn,
    currentPlayerName: currentPlayer(room)?.name,
    winner: room.winner || null,
    message: room.message || ""
  };
}
function sendRoom(room) {
  for (const p of room.players) io.to(p.id).emit("state", publicState(room, p.id));
}
function errorTo(socket, message) { socket.emit("gameError", message); }
function getRoomFor(socket) {
  const id = socket.data.roomId;
  return id ? rooms.get(id) : null;
}
function removePlayer(socket) {
  const room = getRoomFor(socket);
  if (!room) return;
  room.players = room.players.filter(p => p.id !== socket.id);
  socket.leave(room.id);
  socket.data.roomId = null;
  if (!room.players.length) rooms.delete(room.id);
  else {
    if (room.turn >= room.players.length) room.turn = 0;
    if (room.status === "playing" && room.players.length < 2) {
      room.status = "waiting";
      room.message = "A player left. Waiting for another player.";
    }
    sendRoom(room);
  }
}

io.on("connection", socket => {
  socket.on("createRoom", ({ name } = {}) => {
    if (getRoomFor(socket)) removePlayer(socket);
    let id;
    do { id = makeId(); } while (rooms.has(id));
    const room = { id, players: [], status: "waiting", deck: [], discard: [], turn: 0, direction: 1, activeColor: null, winner: null, message: "Waiting for players to join." };
    rooms.set(id, room);
    join(socket, room, name);
  });

  socket.on("joinRoom", ({ roomId, name } = {}) => {
    if (getRoomFor(socket)) removePlayer(socket);
    const room = rooms.get(String(roomId || "").trim());
    if (!room) return errorTo(socket, "Room not found. Check the 5-digit code.");
    if (room.status !== "waiting") return errorTo(socket, "This game has already started.");
    if (room.players.length >= 10) return errorTo(socket, "This room is full (maximum 10 players).");
    join(socket, room, name);
  });

  socket.on("startGame", () => {
    const room = getRoomFor(socket);
    if (!room) return errorTo(socket, "Join a room first.");
    if (room.players[0].id !== socket.id) return errorTo(socket, "Only the room creator can start the game.");
    if (room.players.length < 2) return errorTo(socket, "You need at least 2 players.");
    room.deck = createDeck();
    room.discard = [];
    room.direction = 1;
    room.turn = 0;
    room.winner = null;
    room.activeColor = null;
    for (const p of room.players) { p.hand = []; draw(room, p, 7); }
    let first = room.deck.pop();
    while (first.color === "wild") { room.deck.unshift(first); first = room.deck.pop(); }
    room.discard.push(first);
    room.activeColor = first.color;
    room.status = "playing";
    room.message = "Game started! " + room.players[0].name + " goes first.";
    if (first.value === "Skip") nextTurn(room, 2);
    else if (first.value === "Reverse") { room.direction = -1; nextTurn(room, 1); }
    else if (first.value === "Draw Two") { draw(room, currentPlayer(room), 2); nextTurn(room, 1); }
    sendRoom(room);
  });

  socket.on("playCard", ({ cardId, chosenColor } = {}) => {
    const room = getRoomFor(socket);
    if (!room || room.status !== "playing") return errorTo(socket, "The game is not active.");
    const player = currentPlayer(room);
    if (player.id !== socket.id) return errorTo(socket, "It's not your turn.");
    const index = player.hand.findIndex(c => c.id === cardId);
    if (index < 0) return errorTo(socket, "That card is not in your hand.");
    const card = player.hand[index];
    const top = room.discard[room.discard.length - 1];
    const matches = card.color === "wild" || card.color === room.activeColor || card.value === top.value;
    if (!matches) return errorTo(socket, "Play a card matching the colour or number, or use a Wild card.");
    if (card.value === "Wild Draw Four") {
      const hasColor = player.hand.some(c => c.color === room.activeColor && c.id !== card.id);
      if (hasColor) return errorTo(socket, "You can only play Wild Draw Four when you have no card of the active colour.");
    }
    if (card.color === "wild" && !COLORS.includes(chosenColor)) return errorTo(socket, "Choose a colour for your Wild card.");

    player.hand.splice(index, 1);
    room.discard.push(card);
    room.activeColor = card.color === "wild" ? chosenColor : card.color;
    room.message = `${player.name} played ${card.value}${card.color === "wild" ? " and chose " + chosenColor : ""}.`;

    if (!player.hand.length) {
      room.status = "finished";
      room.winner = player.name;
      room.message = `${player.name} wins! 🎉`;
      return sendRoom(room);
    }

    if (card.value === "Reverse") {
      room.direction *= -1;
      if (room.players.length === 2) nextTurn(room, 2);
      else nextTurn(room, 1);
    } else if (card.value === "Skip") {
      nextTurn(room, 2);
    } else if (card.value === "Draw Two") {
      nextTurn(room, 1);
      draw(room, currentPlayer(room), 2);
      nextTurn(room, 1);
    } else if (card.value === "Wild Draw Four") {
      nextTurn(room, 1);
      draw(room, currentPlayer(room), 4);
      nextTurn(room, 1);
    } else {
      nextTurn(room, 1);
    }
    sendRoom(room);
  });

  socket.on("drawCard", () => {
    const room = getRoomFor(socket);
    if (!room || room.status !== "playing") return errorTo(socket, "The game is not active.");
    const player = currentPlayer(room);
    if (player.id !== socket.id) return errorTo(socket, "It's not your turn.");
    draw(room, player, 1);
    room.message = `${player.name} drew a card.`;
    nextTurn(room, 1);
    sendRoom(room);
  });

  socket.on("leaveRoom", () => removePlayer(socket));
  socket.on("disconnect", () => removePlayer(socket));
});

function join(socket, room, name) {
  const cleanName = String(name || "Player").trim().slice(0, 16) || "Player";
  room.players.push({ id: socket.id, name: cleanName, hand: [] });
  socket.join(room.id);
  socket.data.roomId = room.id;
  room.message = `${cleanName} joined the room.`;
  sendRoom(room);
}
server.listen(PORT, () => console.log(`UNO FRIENDS running on port ${PORT}`));
