async function loadPublishedListings() {
    const records = await campusApi("listings");
    for (const [kind, id, empty] of [
        ["event", "publishedEvents", "No upcoming events."],
        ["opportunity", "publishedOpportunities", "No open opportunities."],
        ["event", "exploreEvents", "No upcoming events."],
        ["opportunity", "exploreOpportunities", "No open opportunities."]
    ]) {
        const container = document.getElementById(id);
        const rows = records.filter(listing => listing.kind === kind).map(listingRow);
        container.replaceChildren(...rows);
        if (!rows.length) container.textContent = empty;
    }
}

async function loadLeaderboard() {
    const groups = await campusApi("leaderboard");
    const list = document.getElementById("campusLeaderboard");
    list.replaceChildren(...groups.map(group => {
        const row = document.createElement("li");
        row.textContent = group.name + " · " + group.members + (group.members === 1 ? " member" : " members");
        return row;
    }));
    if (!groups.length) {
        const row = document.createElement("li");
        row.textContent = "Rankings start when students join groups.";
        list.append(row);
    }
}

const broadcastForm = document.getElementById("broadcastForm");
const video = document.getElementById("broadcastVideo");
const broadcastStage = document.getElementById("broadcastStage");
const openBroadcastSetup = document.getElementById("openBroadcastSetup");
const broadcastTitle = document.getElementById("broadcastTitle");
openBroadcastSetup.addEventListener("click", () => {
    broadcastForm.hidden = !broadcastForm.hidden;
    openBroadcastSetup.setAttribute("aria-expanded", String(!broadcastForm.hidden));
    openBroadcastSetup.textContent = broadcastForm.hidden ? "Go live" : "Cancel";
    if (!broadcastForm.hidden) broadcastTitle.focus();
});
const stopBroadcast = document.getElementById("stopBroadcast");
const broadcastStatus = document.getElementById("broadcastStatus");
const broadcastSound = document.getElementById("broadcastSound");
video.addEventListener("volumechange", () => {
    broadcastSound.textContent = video.muted ? "Turn on sound" : "Mute sound";
});
broadcastSound.addEventListener("click", () => {
    video.muted = !video.muted;
    if (!video.muted) video.play().catch(campusError);
});
let activeBroadcast;
let loadingRooms = false;

function gatherIce(peer) {
    if (peer.iceGatheringState === "complete") return Promise.resolve();
    return new Promise(resolve => {
        const finish = () => {
            clearTimeout(timeout);
            peer.removeEventListener("icegatheringstatechange", check);
            resolve();
        };
        const check = () => { if (peer.iceGatheringState === "complete") finish(); };
        const timeout = setTimeout(finish, 8000);
        peer.addEventListener("icegatheringstatechange", check);
    });
}

function showBroadcast(active, message = "") {
    broadcastStage.hidden = !active;
    broadcastSound.hidden = !active || active.host;
    openBroadcastSetup.hidden = Boolean(active);
    openBroadcastSetup.setAttribute("aria-expanded", "false");
    openBroadcastSetup.textContent = "Go live";
    stopBroadcast.textContent = active?.host ? "End stream" : "Leave stream";
    broadcastForm.hidden = true;
    document.getElementById("broadcastNowTitle").textContent = active?.title || "";
    broadcastStatus.textContent = message;
}

async function closeBroadcast(notify = true) {
    const active = activeBroadcast;
    activeBroadcast = null;
    if (!active) return;
    clearInterval(active.timer);
    active.stream?.getTracks().forEach(track => track.stop());
    active.connections.forEach(entry => entry.peer.close());
    video.srcObject = null;
    showBroadcast(null);
    if (notify && active.id) await campusApi("broadcast", { id: active.id, action: active.host ? "end" : "leave" });
}

function signal(active, action, extra = {}) {
    return campusApi("broadcast", { id: active.id, action, ...extra });
}

async function pollBroadcast(active) {
    if (activeBroadcast !== active || active.polling) return;
    active.polling = true;
    try {
        const result = await signal(active, "poll");
        if (activeBroadcast !== active) return;
        if (!active.host) {
            const peer = active.connections.get("host").peer;
            if (result.answer && !peer.remoteDescription) await peer.setRemoteDescription({ type: "answer", sdp: result.answer });
            return;
        }
        for (const [id, entry] of active.connections) {
            if (!result.some(viewer => viewer.id === id && viewer.offer === entry.offer)) {
                entry.peer.close();
                active.connections.delete(id);
            }
        }
        await Promise.all(result.filter(viewer => !viewer.answered).map(async viewer => {
            if (active.connections.has(viewer.id)) return;
            const peer = new RTCPeerConnection({ iceServers: active.iceServers });
            active.connections.set(viewer.id, { peer, offer: viewer.offer });
            try {
                active.stream.getTracks().forEach(track => peer.addTrack(track, active.stream));
                await peer.setRemoteDescription({ type: "offer", sdp: viewer.offer });
                await peer.setLocalDescription(await peer.createAnswer());
                await gatherIce(peer);
                if (activeBroadcast === active) await signal(active, "answer", { viewer: viewer.id, offer: viewer.offer, sdp: peer.localDescription.sdp });
            } catch {
                peer.close();
                active.connections.delete(viewer.id);
            }
        }));
    } catch (error) {
        if (activeBroadcast === active) {
            await closeBroadcast(false);
            showBroadcast(null, error.message);
        }
    } finally {
        active.polling = false;
    }
}

function startPolling(active) {
    active.timer = setInterval(() => pollBroadcast(active), 1500);
    pollBroadcast(active);
}

broadcastForm.addEventListener("submit", event => {
    event.preventDefault();
    campusAction(event.submitter, async () => {
        if (activeBroadcast) return;
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Open Campora over HTTPS to use your camera.");
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        try {
            const title = broadcastTitle.value;
            const iceServers = await campusApi("ice");
            const room = await campusApi("broadcast", { action: "start", title });
            const active = { ...room, title, iceServers, host: true, stream, connections: new Map() };
            activeBroadcast = active;
            video.muted = true;
            video.srcObject = stream;
            showBroadcast(active, "You’re live.");
            startPolling(active);
        } catch (error) {
            stream.getTracks().forEach(track => track.stop());
            throw error;
        }
        loadBroadcasts().catch(campusError);
    });
});

async function watchBroadcast(room) {
    if (activeBroadcast) return;
    const iceServers = await campusApi("ice");
    if (activeBroadcast) return;
    const peer = new RTCPeerConnection({ iceServers });
    const active = { id: room.id, title: room.title, host: false, connections: new Map([["host", { peer }]]) };
    activeBroadcast = active;
    showBroadcast(active, "Connecting to the stream…");
    broadcastStage.scrollIntoView({ block: "nearest" });
    video.muted = true;
    peer.ontrack = event => { video.srcObject = event.streams[0]; };
    peer.onconnectionstatechange = () => {
        if (activeBroadcast !== active) return;
        if (peer.connectionState === "connected") broadcastStatus.textContent = "Watching " + room.title + ".";
        if (peer.connectionState === "failed") {
            closeBroadcast().catch(campusError);
            broadcastStatus.textContent = "Could not connect to this broadcast.";
        }
    };
    try {
        peer.addTransceiver("video", { direction: "recvonly" });
        peer.addTransceiver("audio", { direction: "recvonly" });
        await peer.setLocalDescription(await peer.createOffer());
        await gatherIce(peer);
        if (activeBroadcast !== active) return;
        await signal(active, "offer", { sdp: peer.localDescription.sdp });
        if (activeBroadcast === active) startPolling(active);
        else await signal(active, "leave");
    } catch (error) {
        if (activeBroadcast === active) await closeBroadcast(false);
        throw error;
    }
}

async function loadBroadcasts() {
    if (loadingRooms) return;
    loadingRooms = true;
    try {
        const { rooms } = await campusApi("broadcast");
        const container = document.getElementById("broadcastRooms");
        const key = JSON.stringify(rooms);
        if (container.dataset.rooms === key) return;
        container.dataset.rooms = key;
        container.replaceChildren(...rooms.map(room => {
            const row = document.createElement("article");
            row.className = "broadcast-room";
            const info = document.createElement("div");
            const live = document.createElement("span");
            live.className = "broadcast-live-label";
            live.textContent = "Live";
            const title = document.createElement("h4");
            title.textContent = room.title;
            const viewers = document.createElement("p");
            const count = room.viewers || 0;
            viewers.textContent = room.own ? "Your stream" : count + (count === 1 ? " viewer" : " viewers");
            info.append(live, title, viewers);
            row.append(info);
            if (!room.own) row.append(campusButton("Watch live", () => watchBroadcast(room)));
            return row;
        }));
        if (!rooms.length) {
            const empty = document.createElement("p");
            empty.className = "section-empty";
            empty.textContent = "No one is live right now.";
            container.append(empty);
        }
    } finally { loadingRooms = false; }
}

stopBroadcast.addEventListener("click", () => campusAction(stopBroadcast, async () => {
    await closeBroadcast();
    await loadBroadcasts();
}));
window.addEventListener("pagehide", () => {
    const active = activeBroadcast;
    if (!active) return;
    navigator.sendBeacon("/api/broadcast", JSON.stringify({ id: active.id, action: active.host ? "end" : "leave" }));
    closeBroadcast(false);
});

function refreshCampusOperations(tab) {
    if (["home", "opportunities", "explore"].includes(tab)) loadPublishedListings().catch(campusError);
    if (tab === "home") loadLeaderboard().catch(campusError);
    if (tab === "live") loadBroadcasts().catch(campusError);
}

document.getElementById("adminLink").hidden = !window.camporaModerator;
document.getElementById("settingsAdminLink").hidden = !window.camporaModerator;
refreshCampusOperations("home");
setInterval(() => {
    if (!document.hidden && document.getElementById("tab-live").classList.contains("active")) loadBroadcasts().catch(campusError);
}, 4000);
