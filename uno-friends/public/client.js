const socket = io();
const $ = id => document.getElementById(id);
let state = null, isHost = false, pendingWild = null, toastTimer;

function show(section) {
  ["home","lobby","game"].forEach(id => $(id).classList.toggle("hidden", id !== section));
}
function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.remove("hidden");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}
function emitWithName(event, name, extra = {}) { socket.emit(event, { name: name.trim(), ...extra }); }

$("createForm").addEventListener("submit", e => {
  e.preventDefault(); isHost = true;
  emitWithName("createRoom", $("createName").value);
});
$("joinForm").addEventListener("submit", e => {
  e.preventDefault(); isHost = false;
  emitWithName("joinRoom", $("joinName").value, { roomId: $("roomCode").value });
});
$("roomCode").addEventListener("input", e => e.target.value = e.target.value.replace(/\D/g,"").slice(0,5));
$("copyCode").onclick = async () => {
  try { await navigator.clipboard.writeText(state.id); toast("Room code copied!"); }
  catch { toast("Room ID: " + state.id); }
};
$("startGame").onclick = () => socket.emit("startGame");
$("leaveLobby").onclick = () => { socket.emit("leaveRoom"); state = null; show("home"); };
$("leaveGame").onclick = () => { socket.emit("leaveRoom"); state = null; show("home"); };
$("drawButton").onclick = () => socket.emit("drawCard");
$("unoButton").onclick = () => toast("UNO! Remember to call UNO when you have one card left.");
$("colorPicker").querySelectorAll("button").forEach(button => {
  button.onclick = () => {
    if (!pendingWild) return;
    socket.emit("playCard", { cardId: pendingWild, chosenColor: button.dataset.color });
    pendingWild = null; $("colorPicker").classList.add("hidden");
  };
});

socket.on("state", s => {
  state = s;
  if (s.status === "waiting") renderLobby(s);
  else renderGame(s);
});
socket.on("gameError", message => toast(message));
socket.on("connect_error", () => toast("Connection problem. Refresh and try again."));

function renderLobby(s) {
  show("lobby");
  $("roomCodeDisplay").textContent = s.id;
  $("playerCount").textContent = `${s.players.length}/10`;
  $("lobbyPlayers").innerHTML = s.players.map((p,i) => `<div class="player-tile"><div class="player-avatar">${escapeHtml(p.name[0].toUpperCase())}</div>${escapeHtml(p.name)}<small>${i===0?"HOST":"PLAYER"}</small></div>`).join("");
  $("hostArea").classList.toggle("hidden", !isHost);
  $("startGame").disabled = s.players.length < 2;
  $("startGame").style.opacity = s.players.length < 2 ? ".55" : "1";
  $("lobbyHint").textContent = s.message || "Share your code and wait for friends.";
}
function renderGame(s) {
  show("game");
  $("turnPill").textContent = s.players.find(p=>p.isYou)?.isTurn ? "YOUR TURN" : `${s.currentPlayerName}'S TURN`;
  $("opponents").innerHTML = s.players.filter(p=>!p.isYou).map(p=>`<div class="opponent ${p.isTurn?"active":""}">${escapeHtml(p.name)}<small>${p.count} cards ${p.isTurn?"· PLAYING":""}</small></div>`).join("");
  $("direction").textContent = s.direction === 1 ? "↻" : "↺";
  $("gameMessage").textContent = s.message;
  $("handCount").textContent = `(${s.hand.length})`;
  const top = s.topCard;
  if (top) {
    const topEl = $("topCard");
    topEl.className = "playing-card " + top.color;
    topEl.style.background = colorValue(top.color);
    topEl.innerHTML = `<b>${cardLabel(top.value)}</b>`;
  }
  const myTurn = !!s.players.find(p=>p.isYou)?.isTurn && s.status === "playing";
  $("drawButton").disabled = !myTurn;
  $("drawButton").style.opacity = myTurn ? "1" : ".55";
  $("hand").innerHTML = "";
  s.hand.forEach(card => {
    const button = document.createElement("button");
    button.className = "card " + card.color;
    button.innerHTML = `${cardLabel(card.value)}<small>${card.color.toUpperCase()}</small>`;
    button.disabled = !myTurn;
    button.title = `${card.color} ${card.value}`;
    button.onclick = () => {
      if (card.color === "wild") {
        pendingWild = card.id;
        $("colorPicker").classList.remove("hidden");
      } else socket.emit("playCard", { cardId: card.id });
    };
    $("hand").appendChild(button);
  });
  $("colorPicker").classList.add("hidden");
  $("winnerBanner").classList.toggle("hidden", s.status !== "finished");
  if (s.status === "finished") $("winnerBanner").textContent = `🏆 ${s.winner} wins! Refresh to start a new room.`;
}
function colorValue(color) {
  return ({red:"#ed3d48",yellow:"#f4c52e",green:"#20a66b",blue:"#238ee5",wild:"conic-gradient(#ed3d48 0 25%,#f4c52e 0 50%,#20a66b 0 75%,#238ee5 0)"})[color] || "#202c48";
}
function cardLabel(value) {
  return ({ "Skip":"⊘", "Reverse":"↻", "Draw Two":"+2", "Wild":"✦", "Wild Draw Four":"+4" })[value] || value;
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
