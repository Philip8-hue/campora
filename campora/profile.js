document.addEventListener("DOMContentLoaded", () => {
    const target = new URLSearchParams(location.search).get("id");
    const get = id => document.getElementById(id);
    let profile;
    let posts = [];
    let view = "posts";
    get("editSocialProfileBtn").hidden = true;
    try {
        document.body.classList.toggle("dark-mode", localStorage.getItem(window.camporaAccountId + ":camporaDarkMode") !== "false");
    } catch {}
    async function loadProfile() {
        profile = await campusApi("profile" + (target ? "?id=" + encodeURIComponent(target) : ""));
        document.title = (profile.name || "Student profile") + " | Campora";
        get("socialProfileName").textContent = profile.name || "Anchor student";
        get("socialProfileUsername").textContent = profile.username ? "@" + profile.username : "";
        get("socialProfileBio").textContent = profile.bio || "";
        get("socialProfileDepartment").textContent = profile.department || "";
        renderCampusAvatar(get("socialProfilePicture"), profile.name || "Anchor student", profile.picture);
        get("editSocialProfileBtn").hidden = !profile.own;
        get("followProfileBtn").hidden = profile.own;
        get("followProfileBtn").textContent = profile.followed ? "Unfollow" : "Follow";
        get("messageProfileLink").hidden = profile.own;
        get("messageProfileLink").href = "/?message=" + encodeURIComponent(profile.id);
        get("followProfileBtn").setAttribute("aria-pressed", String(profile.followed));
        get("profileFollowingCount").textContent = Number(profile.following).toLocaleString();
        get("profileFollowersCount").textContent = Number(profile.followers).toLocaleString();
        get("profileLikesCount").textContent = Number(profile.likes).toLocaleString();
        get("profileCounts").hidden = false;
    }
    function renderPosts() {
        const visiblePosts = view === "media" ? posts.filter(post => post.file) : posts;
        get("publicProfilePosts").replaceChildren(...visiblePosts.map(post => {
            const article = document.createElement("article");
            article.className = "profile-timeline-post";
            const header = document.createElement("header");
            const name = document.createElement("strong");
            name.textContent = post.author;
            const time = document.createElement("time");
            const date = new Date(post.created);
            time.dateTime = date.toISOString();
            time.textContent = date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
            header.append(name, time);
            const text = document.createElement("p");
            text.textContent = post.text;
            const open = document.createElement("a");
            open.href = "/?post=" + encodeURIComponent(post.id);
            open.className = "auth-secondary";
            open.textContent = "Open post";
            article.append(header, text);
            if (post.file) {
                const video = post.file.type.startsWith("video/");
                const media = document.createElement(video ? "video" : "img");
                media.src = post.file.url;
                if (video) media.controls = true;
                else { media.alt = "Post attachment"; media.loading = "lazy"; }
                article.append(media);
            }
            article.append(open);
            return article;
        }));
        if (!visiblePosts.length) {
            const empty = document.createElement("p");
            empty.className = "section-empty";
            empty.textContent = view === "media" ? "No photo or video posts yet." : "No posts yet.";
            get("publicProfilePosts").append(empty);
        }
    }
    const tabs = [...document.querySelectorAll("[data-public-profile-tab]")];
    tabs.forEach(tab => tab.addEventListener("click", () => {
        view = tab.dataset.publicProfileTab;
        tabs.forEach(button => button.setAttribute("aria-pressed", String(button === tab)));
        if (profile) renderPosts();
    }));
    get("followProfileBtn").addEventListener("click", event => campusAction(event.currentTarget, async () => {
        await campusApi("follow", { peer: profile.id, enabled: !profile.followed });
        await loadProfile();
    }));
    get("editSocialProfileBtn").addEventListener("click", () => location.assign("/#profile"));
    loadProfile().then(async () => {
        posts = await campusApi("profile-posts?id=" + encodeURIComponent(profile.id));
        renderPosts();
    }).catch(error => {
        get("socialProfileName").textContent = "Profile unavailable";
        get("followProfileBtn").hidden = true;
        get("messageProfileLink").hidden = true;
        get("editSocialProfileBtn").hidden = true;
        get("profileCounts").hidden = true;
        get("publicProfilePosts").replaceChildren();
        campusError(error);
    });
});
