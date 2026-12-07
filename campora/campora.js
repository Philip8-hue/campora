
function openMessageReport(message, refresh) {
    const dialog = document.getElementById("message-report-dialog");
    const form = document.getElementById("message-report-form");
    const cancel = document.getElementById("message-report-cancel");
    document.getElementById("message-report-preview").textContent = message.text;
    form.reset();
    form.querySelector(".campus-action-error")?.remove();
    cancel.onclick = () => dialog.close();
    form.onsubmit = event => {
        event.preventDefault();
        campusAction(event.submitter, async () => {
            const reason = form.elements.reason.value.trim();
            if (!reason) throw new Error("Enter a reason for the report.");
            await campusApi("message-report", { id: message.id, reason });
            dialog.close();
            await refresh();
        });
    };
    dialog.showModal();
    form.elements.reason.focus();
}

document.addEventListener("DOMContentLoaded", () => {
    const feed = document.querySelector(".feed-section");
    const storiesList = document.querySelector(".stories-list");
    const storyUpload = document.getElementById("storyUpload");
    const lostFoundList = document.getElementById("lost-found-list");
    const lostFoundStatus = document.getElementById("lost-found-status");

    async function loadLostFound() {
        try {
            const listings = await campusApi("lost-found");
            lostFoundList.replaceChildren(...listings.map(listing => renderPost(listing, true)));
            lostFoundStatus.textContent = listings.length ? "" : "No lost or found items have been posted yet.";
        } catch (error) {
            lostFoundStatus.textContent = "Could not load Lost & Found. Open Explore to try again.";
            campusError(error);
        }
    }

    document.querySelectorAll('[data-nav="explore"]').forEach(link => link.addEventListener("click", loadLostFound));
    document.querySelectorAll("[data-listing-kind]").forEach(button => {
        button.addEventListener("click", () => openComposer(button.dataset.listingKind));
    });



    // ---------- CREATE POST MODAL ----------

    function openComposer(mode = "post", draft = "", trigger = document.activeElement) {
        document.querySelector(".composer-modal-overlay")?.remove();

        const isConfession = mode === "confession";
        const isPoll = mode === "poll";
        const listingKind = mode === "lost" || mode === "found" ? mode : null;

        const overlay = document.createElement("div");
        overlay.className = "composer-modal-overlay";

        overlay.innerHTML = `
            <section class="composer-modal" role="dialog"
                aria-modal="true" aria-labelledby="composerTitle">

                <header class="composer-modal-header">
                    <h2 id="composerTitle">
                        ${listingKind ? (listingKind === "lost" ? "Post a lost item" : "Post a found item") :
                          isConfession ? "Create an anonymous post" :
                          isPoll ? "Create a campus poll" : "Create post"}
                    </h2>
                    <button type="button" class="composer-close"
                        aria-label="Close">&times;</button>
                </header>

                <form class="composer-form">
                    ${mode === "post" ? `
                        <div class="composer-modes" aria-label="Post type">
                            <button type="button" class="auth-secondary" data-composer-mode="poll">Start a poll</button>
                            <button type="button" class="auth-secondary" data-composer-mode="confession">Post anonymously</button>
                        </div>
                    ` : ""}
                    <div class="composer-identity">
                        <div class="avatar">${isConfession ? "A" : "Y"}</div>
                        <div>
                            <strong>${isConfession ? "Anonymous Student" : "You"}</strong>
                            <p>Sharing with your campus</p>
                        </div>
                    </div>

                    ${listingKind ? '<label for="listing-description">Describe the item and where and when you last saw it.</label>' : ''}
                    <textarea class="composer-textarea" ${listingKind ? 'id="listing-description" required' : ''}
                        placeholder="${listingKind ? "Leave personal contact details out. Students can reach you on Campora." : isPoll ? "Ask your campus a question..." :
                          "What's happening on campus? Share it with everyone..."}"
                        ${listingKind ? '' : 'aria-label="Write your post"'} maxlength="3000"></textarea>

                    ${isPoll ? `
                        <input class="poll-input" placeholder="First option" aria-label="First option" maxlength="160" required>
                        <input class="poll-input" placeholder="Second option" aria-label="Second option" maxlength="160" required>
                    ` : ""}

                    ${!isPoll ? `
                        <div class="composer-media-preview"></div>
                        <label class="composer-upload">
                            <span>${listingKind ? "Add a photo" : "Add photos or videos"}</span>
                            <input class="composer-file" type="file"
                                accept="${listingKind ? 'image/*' : 'image/*,video/*'}" hidden>
                        </label>
                    ` : ""}

                    ${!isConfession && !listingKind ? `
                        <label class="composer-anonymous">
                            <input type="checkbox" class="anonymous-check">
                            Post anonymously
                        </label>
                    ` : ""}

                    <button type="submit" class="composer-publish">
                        ${listingKind ? "Publish listing" : isPoll ? "Publish poll" : "Post"}
                    </button>
                </form>
            </section>
        `;

        document.body.appendChild(overlay);

        const form = overlay.querySelector(".composer-form");
        const textarea = overlay.querySelector(".composer-textarea");
        textarea.value = draft;
        addEmojiPicker(textarea);
        const fileInput = overlay.querySelector(".composer-file");
        const preview = overlay.querySelector(".composer-media-preview");
        let selectedFile = null;
        let previewURL = null;

        textarea.addEventListener("input", () => textarea.setCustomValidity(""));
        textarea.focus();
        function closeComposer(restoreFocus = true) {
            if (previewURL) URL.revokeObjectURL(previewURL);
            document.removeEventListener("keydown", closeOnEscape);
            overlay.remove();
            if (restoreFocus) trigger?.focus();
        }

        function closeOnEscape(event) {
            if (event.key === "Escape") closeComposer();
        }

        overlay.querySelector(".composer-close").addEventListener("click", closeComposer);
        overlay.addEventListener("click", event => {
            if (event.target === overlay) closeComposer();
        });
        document.addEventListener("keydown", closeOnEscape);

        for (const button of form.querySelectorAll("[data-composer-mode]")) {
            button.addEventListener("click", () => {
                const text = textarea.value;
                closeComposer(false);
                openComposer(button.dataset.composerMode, text, trigger);
            });
        }

        fileInput?.addEventListener("change", () => {
            textarea.setCustomValidity("");
            selectedFile = fileInput.files[0];
            form.querySelectorAll("[data-composer-mode]").forEach(button => { button.disabled = Boolean(selectedFile); });
            if (previewURL) URL.revokeObjectURL(previewURL);
            previewURL = null;
            preview.replaceChildren();

            if (!selectedFile) return;

            if (!selectedFile.type.startsWith("image/") &&
                (listingKind || !selectedFile.type.startsWith("video/"))) {
                selectedFile = null;
                form.querySelectorAll("[data-composer-mode]").forEach(button => { button.disabled = false; });
                fileInput.value = "";
                preview.textContent = listingKind ? "Choose an image." : "Choose an image or video.";
                return;
            }

            previewURL = URL.createObjectURL(selectedFile);

            let media;
            if (selectedFile.type.startsWith("image/")) {
                media = document.createElement("img");
                media.alt = "Post preview";
            } else {
                media = document.createElement("video");
                media.controls = true;
            }

            media.src = previewURL;
            media.className = "composer-preview-media";
            preview.append(media, campusButton("Remove attachment", () => {
                URL.revokeObjectURL(previewURL);
                previewURL = null;
                selectedFile = null;
                form.querySelectorAll("[data-composer-mode]").forEach(button => { button.disabled = false; });
                fileInput.value = "";
                preview.replaceChildren();
                fileInput.closest("label").scrollIntoView({ block: "nearest" });
                textarea.focus();
            }));
        });

        form.addEventListener("submit", event => {
            event.preventDefault();

            const text = textarea.value.trim();
            if (!text && (listingKind || !selectedFile)) {
                textarea.setCustomValidity(listingKind ? "Describe the item before publishing." : "Write a post or attach a photo or video.");
                textarea.reportValidity();
                return;
            }

            const anonymous = isConfession ||
                Boolean(overlay.querySelector(".anonymous-check")?.checked);

            const pollData = isPoll ? {
                question: text,
                options: [...overlay.querySelectorAll(".poll-input")]
                    .map(input => input.value.trim())
            } : null;

            if (isPoll && pollData.options.some(option => !option)) return;

            campusAction(form.querySelector('[type="submit"]'), async () => {
                await campusApi("feed", {
                    text, anonymous, file: await campusUpload(selectedFile), poll: pollData?.options, listingKind
                });
                closeComposer();
                await refreshFeed();
                if (listingKind) await loadLostFound();
            });
        });
    }

    function renderPost(record, savedView = false) {
        const { id, text, anonymous, file, poll, author: authorName } = record;
        if (!savedView) document.getElementById("emptyFeed").hidden = true;
        const post = document.createElement("article");
        post.className = "post card";
        post.dataset.author = authorName;
        post.dataset.authorId = record.authorId || "";
        post.dataset.postId = id;
        post.dataset.anonymous = String(anonymous);

        const header = document.createElement("div");
        header.className = "post-header";

        const avatar = document.createElement("div");
        avatar.className = "avatar";
        avatar.textContent = authorName.charAt(0).toUpperCase();

        const author = document.createElement("div");
        author.className = "post-author";

        const name = document.createElement(record.authorId ? "a" : "strong");
        name.textContent = record.own && !anonymous ? "You" : authorName;
        if (record.authorId) {
            name.href = "/profile.html?id=" + encodeURIComponent(record.authorId);
            name.className = "post-profile-link";
        }

        const time = document.createElement("p");
        time.textContent = new Date(record.created).toLocaleString();

        author.append(name, time);

        const menu = document.createElement("button");
        menu.className = "more-button";
        menu.type = "button";
        menu.textContent = "•••";
        menu.setAttribute("aria-label", "Post options");
        menu.setAttribute("aria-expanded", "false");

        header.append(avatar, author, menu);

        const content = document.createElement("p");
        content.className = "post-text";
        content.textContent = text;

        post.append(header);
        if (record.repostedBy) {
            const credit = document.createElement("p");
            credit.className = "repost-credit";
            credit.textContent = record.repostedBy + " reposted";
            header.before(credit);
        }

        if (anonymous) {
            const tag = document.createElement("span");
            tag.className = "post-tag";
            tag.textContent = "Anonymous Post";
            post.append(tag);
        }

        if (record.listing) {
            const tag = document.createElement("span");
            tag.className = "post-tag lost-found-tag";
            const kind = record.listing.kind === "lost" ? "Lost item" : "Found item";
            const setStatus = () => { tag.textContent = kind + (record.listing.resolved ? " · Resolved" : ""); };
            setStatus();
            post.append(tag);
            if (record.own) {
                const label = () => record.listing.resolved ? "Reopen listing" : "Mark resolved";
                const button = campusButton(label(), async () => {
                    const updated = await campusApi("posts/" + id + "/resolve-listing", { resolved: !record.listing.resolved });
                    record.listing = updated.listing;
                    setStatus();
                    button.textContent = label();
                });
                post.append(button);
            }
        }

        post.append(content);

        if (file) {
            const mediaURL = file.url;
            const media = document.createElement(
                file.type.startsWith("video/") ? "video" : "img"
            );

            media.src = mediaURL;
            media.className = "post-attachment";

            if (media.tagName === "VIDEO") media.controls = true;
            else media.alt = "Post attachment";

            post.append(media);
        }

        if (poll) {
            const pollBox = document.createElement("div");
            pollBox.className = "poll";

            const results = document.createElement("p");
            results.className = "poll-footer";
            results.textContent = "0 votes";

            function showVotes(current) {
                const total = current.votes.reduce((sum, value) => sum + value, 0);
                results.textContent = total + (total === 1 ? " vote" : " votes");
                [...pollBox.querySelectorAll("button")].forEach((button, i) => {
                    button.lastElementChild.textContent = total ? Math.round(current.votes[i] / total * 100) + "%" : "";
                    button.setAttribute("aria-pressed", String(current.choice === i));
                    button.disabled = current.choice !== null;
                });
            }
            poll.options.forEach((optionText, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "poll-option";
                const label = document.createElement("span");
                label.textContent = optionText;
                button.append(label, document.createElement("span"));
                button.addEventListener("click", () => {
                    campusApi("posts/" + id + "/vote", { choice: index })
                        .then(updated => showVotes(updated.poll)).catch(campusError);
                });
                pollBox.append(button);
            });
            showVotes(poll);
            pollBox.appendChild(results);
            post.appendChild(pollBox);
        }

        const actions = document.createElement("div");
        actions.className = "post-actions";
        const actionIcon = name => `<svg class="social-icon" aria-hidden="true"><use href="#campora-icon-${name}"></use></svg>`;
        actions.innerHTML = `
            <button type="button" class="like-button" aria-label="Like post">${actionIcon("like")}<span class="action-count like-count"></span></button>
            <button type="button" class="comment-button" aria-label="Comments" aria-expanded="false">${actionIcon("comment")}<span class="action-count comment-count"></span></button>
            <button type="button" class="repost-button" aria-label="Repost">${actionIcon("repost")}</button>
            <button type="button" class="bookmark-btn" aria-label="Save post">${actionIcon("saved")}</button>
            <button type="button" class="share-button" aria-label="Copy post link">${actionIcon("share")}</button>
        `;

        post.append(actions);

        if (!savedView) document.getElementById("emptyFeed").insertAdjacentElement("afterend", post);
        connectPostActions(post, record);
        return post;
    }

    const feedFilters = [...document.querySelectorAll("[data-feed-view]")];
    let feedView = "all";
    let feedRequest = 0;
    async function refreshFeed() {
        const request = ++feedRequest;
        const view = feedView;
        const sharedId = new URLSearchParams(window.location.search).get("post");
        const posts = await campusApi("feed?view=" + view);
        if (view === "all" && sharedId) {
            try {
                const shared = await campusApi("post?id=" + encodeURIComponent(sharedId));
                const existing = posts.findIndex(post => post.id === shared.id);
                if (existing !== -1) posts.splice(existing, 1);
                posts.unshift(shared);
            } catch (error) { campusError(error); }
        }
        if (request !== feedRequest) return;
        feed.querySelectorAll("[data-post-id]").forEach(post => post.remove());
        const emptyFeed = document.getElementById("emptyFeed");
        emptyFeed.hidden = posts.length > 0;
        emptyFeed.textContent = {
            all: "No posts yet. Start the conversation with a campus update.",
            following: "No posts from people you follow yet. Use Search to find other students.",
            anonymous: "No anonymous posts yet. You can write one from the post composer."
        }[view];
        posts.reverse().forEach(post => renderPost(post));
    }

    feedFilters.forEach(button => button.addEventListener("click", () => {
        if (feedView === button.dataset.feedView) return;
        feedView = button.dataset.feedView;
        feedFilters.forEach(filter => {
            filter.classList.toggle("active", filter === button);
            filter.setAttribute("aria-pressed", String(filter === button));
        });
        feed.querySelectorAll("[data-post-id]").forEach(post => post.remove());
        const emptyFeed = document.getElementById("emptyFeed");
        emptyFeed.hidden = false;
        emptyFeed.textContent = "Loading posts…";
        refreshFeed().catch(error => {
            if (feedView !== button.dataset.feedView) return;
            emptyFeed.textContent = "Could not load posts. Open the feed to try again.";
            campusError(error);
        });
    }));

    window.refreshCampusFeed = refreshFeed;
    window.renderCampusPost = renderPost;
    refreshFeed().catch(campusError);

    // ---------- LIKE, COMMENT, SHARE ----------

   
let openPostOptions;

function closePostOptions(restoreFocus = false) {
    if (!openPostOptions) return;
    const { post, button, menu } = openPostOptions;
    openPostOptions = undefined;
    menu.remove();
    post.classList.remove("post-menu-open");
    button.setAttribute("aria-expanded", "false");
    if (restoreFocus && button.isConnected) button.focus();
}

document.addEventListener("pointerdown", event => {
    if (openPostOptions && !openPostOptions.menu.contains(event.target) && !openPostOptions.button.contains(event.target)) closePostOptions();
});
document.addEventListener("focusin", event => {
    if (openPostOptions && !openPostOptions.menu.contains(event.target) && !openPostOptions.button.contains(event.target)) closePostOptions();
});
document.addEventListener("keydown", event => {
    if (openPostOptions?.menu.isConnected && event.key === "Escape") {
        event.preventDefault();
        closePostOptions(true);
    }
});

function connectPostActions(post, record) {
    const likeButton = post.querySelector(".like-button");
    const commentButton = post.querySelector(".comment-button");
    const shareButton = post.querySelector(".share-button");
    const repostButton = post.querySelector(".repost-button");
    const saveButton = post.querySelector(".bookmark-btn");

    // Create a count display if one does not already exist.
    function addCount(button, className) {
        if (!button) return null;

        let count = button.querySelector(".action-count");

        if (!count) {
            count = document.createElement("span");
            count.className = `action-count ${className}`;
            count.textContent = "0";
            button.appendChild(count);
        }

        return count;
    }

    const likeCount = addCount(likeButton, "like-count");
    const commentCount = addCount(commentButton, "comment-count");

    // Prevent duplicate event handlers if this function runs again.
    if (post.dataset.actionsConnected === "true") return;
    post.dataset.actionsConnected = "true";

    if (record) {
        const path = "posts/" + record.id + "/";
        function update(updated) {
            record = updated;
            likeCount.textContent = record.likes;
            commentCount.textContent = record.comments;
            likeButton.setAttribute("aria-pressed", String(record.liked));
            likeButton.classList.toggle("liked", record.liked);
            likeButton.setAttribute("aria-label", `Like post, ${record.likes} ${record.likes === 1 ? "like" : "likes"}`);
            commentButton.setAttribute("aria-label", `${record.comments} ${record.comments === 1 ? "comment" : "comments"}`);
            saveButton.setAttribute("aria-pressed", String(record.saved));
            saveButton.classList.toggle("bookmarked", record.saved);
            repostButton.setAttribute("aria-pressed", String(record.reposted));
            repostButton.classList.toggle("reposted", record.reposted);
            likeButton.title = "Like";
            commentButton.title = "Comments";
            saveButton.title = record.saved ? "Remove from saved" : "Save";
            repostButton.title = record.reposted ? "Undo repost" : "Repost";
        }
        update(record);
        likeButton.addEventListener("click", () => campusAction(likeButton, async () => {
            const wasLiked = record.liked;
            update(await campusApi(path + "like", { enabled: !record.liked }));
            if (!wasLiked && record.liked) {
                const heart = document.createElement("span");
                heart.className = "like-reaction-burst";
                heart.setAttribute("aria-hidden", "true");
                heart.textContent = "❤️";
                likeButton.append(heart);
                setTimeout(() => heart.remove(), 900);
            }
        }));
        saveButton.addEventListener("click", () => campusAction(saveButton, async () => {
            update(await campusApi(path + "save", { enabled: !record.saved }));
            if (!record.saved && (post.closest("#tab-saved") ||
                post.closest("#studentProfilePosts") && document.querySelector('[data-profile-tab="saved"].active'))) {
                post.remove();
            }
        }));
        repostButton.addEventListener("click", () => campusAction(repostButton, async () => {
            update(await campusApi(path + "repost", { enabled: !record.reposted }));
            if (feed.contains(post)) {
                const restoreFocus = document.activeElement === repostButton;
                await refreshFeed();
                if (restoreFocus) [...feed.querySelectorAll("[data-post-id]")]
                    .find(item => item.dataset.postId === record.id)?.querySelector(".repost-button")?.focus();
            }
        }));
        commentButton.addEventListener("click", () => campusAction(commentButton, async () => {
            let area = post.querySelector(".comment-area");
            if (area && !area.hidden) {
                area.hidden = true;
                commentButton.setAttribute("aria-expanded", "false");
                return;
            }
            if (!area) {
                area = document.createElement("form");
                area.className = "comment-area";
                area.innerHTML = '<input aria-label="Write a comment" placeholder="Write a comment" maxlength="1000" required><button type="submit">Send</button><div class="comment-list"></div>';
                addEmojiPicker(area.querySelector("input"));
                post.querySelector(".post-actions").before(area);
                area.addEventListener("submit", event => {
                    event.preventDefault();
                    campusAction(area.querySelector('[type="submit"]'), async () => {
                        update(await campusApi(path + "comments", { text: area.querySelector("input").value }));
                        area.reset();
                        await refreshComments();
                    });
                });
            }
            async function refreshComments() {
                const comments = await campusApi(path + "comments");
                area.querySelector(".comment-list").replaceChildren(...comments.map(comment => {
                    const line = document.createElement("p");
                    line.textContent = comment.author + ": " + comment.text;
                    return line;
                }));
            }
            await refreshComments();
            area.hidden = false;
            commentButton.setAttribute("aria-expanded", "true");
            area.querySelector("input").focus();
        }));
    }

    shareButton.addEventListener("click", () => campusAction(shareButton, async () => {
        const url = new URL("/", window.location.origin);
        url.searchParams.set("post", record.id);
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(url.href);
            shareButton.setAttribute("aria-label", "Post link copied");
            shareButton.title = "Post link copied";
            shareButton.classList.add("copied");
            window.setTimeout(() => {
                shareButton.setAttribute("aria-label", "Copy post link");
                shareButton.title = "Copy post link";
                shareButton.classList.remove("copied");
            }, 1800);
        } else if (navigator.share) {
            await navigator.share({ title: "Campora post", url: url.href });
        } else {
            throw new Error("Link sharing requires a secure connection.");
        }
    }));

    // POST OPTIONS
    post.querySelector(".more-button")?.addEventListener("click", event => {
        const button = event.currentTarget;
        if (openPostOptions?.button === button) {
            closePostOptions(true);
            return;
        }
        closePostOptions();

        const menu = document.createElement("div");
        menu.className = "post-menu";
        menu.setAttribute("role", "group");
        menu.setAttribute("aria-label", "Post actions");
        const dismiss = () => {
            if (openPostOptions?.menu === menu) closePostOptions();
        };

        const reportButton = document.createElement("button");
        reportButton.type = "button";
        reportButton.textContent = "Report post";

        reportButton.addEventListener("click", async () => {
            if (!record) return;
            try { await campusApi("posts/" + record.id + "/report", {}); }
            catch (error) { campusError(error); return; }
            reportButton.textContent = "Report submitted";
        });

        menu.appendChild(reportButton);
        if (record.own) menu.append(campusButton("Edit caption", () => {
            dismiss();
            editCaption(post.querySelector(".post-header"), record.text, 3000, async value => {
                const updated = await campusApi("posts/" + record.id + "/edit", { text: value });
                record.text = updated.text;
                const caption = post.querySelector(".post-text");
                if (caption) {
                    caption.textContent = updated.text;
                    caption.hidden = !updated.text;
                } else if (updated.text) {
                    const paragraph = document.createElement("p");
                    paragraph.className = "post-text";
                    paragraph.textContent = updated.text;
                    post.querySelector(".post-header").after(paragraph);
                }
            });
        }));
        if (record.own || window.camporaModerator) menu.append(campusButton("Delete post", async () => {
            if (!window.confirm("Permanently delete this post and its comments?")) return;
            await campusApi("posts/" + record.id + "/delete", {});
            dismiss();
            document.querySelectorAll("[data-post-id]").forEach(item => {
                if (item.dataset.postId === record.id) item.remove();
            });
            await window.refreshCampusFeed();
            if (record.listing && lostFoundList.closest(".tab-page").classList.contains("active")) await loadLostFound();
        }));
        if (!record.own && record.authorId) {
            for (const [kind, label] of [["mute", "Mute posts"], ["block", "Block account"]]) {
                const action = campusButton(label, async () => {
                    if (kind === "block" && !window.confirm("Block " + record.author + " and remove your connection?")) return;
                    await campusApi("people-preferences", { peer: record.authorId, kind, enabled: true });
                    dismiss();
                    document.querySelectorAll("[data-post-id]").forEach(item => {
                        if (item.dataset.authorId === record.authorId) item.remove();
                    });
                    await window.refreshCampusFeed();
                });
                if (kind === "block") action.classList.add("post-menu-danger");
                menu.append(action);
            }
        }
        post.querySelector(".post-header").append(menu);
        post.classList.add("post-menu-open");
        button.setAttribute("aria-expanded", "true");
        openPostOptions = { post, button, menu };
        menu.querySelector("button").focus({ preventScroll: true });
    });
}

    function editCaption(anchor, value, maximum, save) {
        if (anchor.nextElementSibling?.classList.contains("caption-editor")) return;
        const editor = document.createElement("div");
        editor.className = "caption-editor";
        const input = document.createElement("textarea");
        input.setAttribute("aria-label", "Caption");
        input.value = value;
        input.maxLength = maximum;
        input.rows = 3;
        editor.append(input, campusButton("Save caption", async () => {
            await save(input.value);
            editor.remove();
        }), campusButton("Cancel", () => editor.remove()));
        anchor.after(editor);
        addEmojiPicker(input);
        input.focus();
    }

    function actionsAfterPost(post) {
        return post.querySelector(".post-actions");
    }


    // ---------- STORIES ----------

    let storyItems = [];
    let storyRequest = 0;
    const openedStories = new Set();
    const storySummary = storiesList.closest("details").querySelector("summary");
    const unseenCount = document.getElementById("storyUnseenCount");

    function storyIsUnseen(story) {
        return !story.own && !story.seen && !openedStories.has(story.id);
    }

    function updateStoryRings() {
        const unseen = new Set(storyItems.filter(storyIsUnseen).map(story => story.id));
        unseenCount.textContent = unseen.size;
        unseenCount.hidden = !unseen.size;
        storySummary.setAttribute("aria-label", unseen.size ? "Stories, " + unseen.size + " unseen" : "Stories");
        for (const card of storiesList.querySelectorAll("[data-story-index]")) {
            const story = storyItems[Number(card.dataset.storyIndex)];
            const label = card.querySelector(".story-name").textContent;
            const isUnseen = storyIsUnseen(story);
            card.classList.toggle("story-unseen", isUnseen);
            card.setAttribute("aria-label", (isUnseen ? "Unseen story: " : "Story: ") + label);
        }
    }

    function recordStoryOpen(story) {
        if (!storyIsUnseen(story)) return;
        openedStories.add(story.id);
        updateStoryRings();
        campusApi("stories", { action: "seen", id: story.id }).catch(() => {
            openedStories.delete(story.id);
            updateStoryRings();
        });
    }

    function renderStory(story, index) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "story-card own-story";
        card.dataset.storyIndex = index;

        const ring = document.createElement("span");
        ring.className = "story-ring";
        ring.setAttribute("aria-hidden", "true");

        const thumbnail = document.createElement("span");
        thumbnail.className = "story-thumbnail";

        const video = story.type.startsWith("video/");
        const thumb = document.createElement(video ? "video" : "img");
        thumb.src = story.url;
        if (video) {
            thumb.muted = true;
            thumb.playsInline = true;
            thumb.preload = "metadata";
        } else {
            thumb.alt = "";
            thumb.loading = "lazy";
        }
        thumbnail.append(thumb);
        ring.append(thumbnail);

        const label = document.createElement("span");
        label.className = "story-name";
        label.textContent = story.repostedBy ? story.repostedBy + " reposted " + story.author : story.author;

        card.append(ring, label);
        card.addEventListener("click", () => openStoryViewer(index, card));
        return card;
    }

    function openStoryViewer(index, trigger) {
        const queue = [...storyItems];
        const openedId = queue[index].id;
        const viewer = document.createElement("dialog");
        viewer.className = "story-viewer";
        viewer.innerHTML = '<div class="story-viewer-shell">' +
            '<div class="story-viewer-top">' +
                '<div><strong id="story-viewer-title"></strong><p class="story-position" aria-live="polite"></p></div>' +
                '<button type="button" class="story-viewer-close" aria-label="Close story">×</button>' +
            '</div>' +
            '<progress class="story-track" aria-hidden="true"></progress>' +
            '<div class="story-stage"></div>' +
            '<p class="story-caption"></p>' +
            '<div class="story-viewer-navigation" aria-label="Story navigation">' +
                '<button type="button" class="auth-secondary" data-story-step="-1">Previous</button>' +
                '<button type="button" class="auth-secondary" data-story-step="1">Next</button>' +
            '</div>' +
            '<div class="story-owner-actions"></div>' +
        '</div>';
        viewer.setAttribute("aria-labelledby", "story-viewer-title");
        const title = viewer.querySelector("#story-viewer-title");
        const position = viewer.querySelector(".story-position");
        const track = viewer.querySelector(".story-track");
        const stage = viewer.querySelector(".story-stage");
        const caption = viewer.querySelector(".story-caption");
        const actions = viewer.querySelector(".story-owner-actions");
        const previous = viewer.querySelector('[data-story-step="-1"]');
        const next = viewer.querySelector('[data-story-step="1"]');
        const close = viewer.querySelector(".story-viewer-close");
        let swipeStart;
        let swiped = false;

        function showCurrentStory() {
            const story = queue[index];
            title.textContent = story.author;
            position.textContent = "Story " + (index + 1) + " of " + queue.length;
            track.max = queue.length;
            track.value = index + 1;
            previous.disabled = index === 0;
            next.textContent = index === queue.length - 1 ? "Done" : "Next";
            caption.textContent = story.caption;
            caption.hidden = !story.caption;

            const video = story.type.startsWith("video/");
            const media = document.createElement(video ? "video" : "img");
            media.className = "story-viewer-media";
            media.src = story.url;
            media.draggable = false;
            if (video) {
                media.controls = true;
                media.autoplay = true;
                media.playsInline = true;
            } else {
                media.alt = "Story by " + story.author;
            }
            stage.querySelector("video")?.pause();
            stage.replaceChildren(media);

            viewer.querySelector(".caption-editor")?.remove();
            actions.replaceChildren();
            if (story.own) {
                actions.append(campusButton("Edit caption", () => {
                    editCaption(actions, story.caption, 250, async value => {
                        await campusApi("stories", { action: "edit", id: story.id, caption: value });
                        story.caption = value.trim();
                        if (queue[index] === story) {
                            caption.textContent = story.caption;
                            caption.hidden = !story.caption;
                        }
                        await refreshStories();
                    });
                }), campusButton("Delete story", async () => {
                    if (!window.confirm("Permanently delete this story?")) return;
                    await campusApi("stories", { action: "delete", id: story.id });
                    viewer.close();
                    await refreshStories();
                }));
            } else {
                actions.append(campusButton(story.repostOwn ? "Undo story repost" : "Repost story", async () => {
                    await campusApi("stories", { action: "repost", id: story.id, enabled: !story.repostOwn });
                    viewer.close();
                    await refreshStories();
                }));
            }

            recordStoryOpen(story);
        }

        function step(direction) {
            if (index + direction < 0) return;
            if (index + direction >= queue.length) {
                viewer.close();
                return;
            }
            index += direction;
            showCurrentStory();
        }

        previous.addEventListener("click", () => {
            step(-1);
            if (previous.disabled) next.focus();
        });
        next.addEventListener("click", () => step(1));
        close.addEventListener("click", () => viewer.close());
        viewer.addEventListener("click", event => {
            if (event.target === viewer) viewer.close();
        });
        viewer.addEventListener("keydown", event => {
            if (event.target.closest("input, textarea, select, video") || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            step(event.key === "ArrowLeft" ? -1 : 1);
        });

        stage.addEventListener("pointerdown", event => {
            if (!event.isPrimary || event.button !== 0) return;
            swiped = false;
            swipeStart = undefined;
            const video = event.target.closest("video");
            if (video && event.clientY >= video.getBoundingClientRect().bottom - 45) return;
            swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
        });
        stage.addEventListener("pointercancel", () => { swipeStart = undefined; });
        stage.addEventListener("pointerup", event => {
            if (swipeStart?.id !== event.pointerId) return;
            const dx = event.clientX - swipeStart.x;
            const dy = event.clientY - swipeStart.y;
            swipeStart = undefined;
            if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
            swiped = true;
            step(dx < 0 ? 1 : -1);
        });
        stage.addEventListener("click", event => {
            if (swiped || event.target.closest("video")) return;
            const bounds = stage.getBoundingClientRect();
            step(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
        });

        viewer.addEventListener("close", () => {
            stage.querySelector("video")?.pause();
            viewer.remove();
            const replacement = [...storiesList.querySelectorAll("[data-story-index]")]
                .find(card => storyItems[Number(card.dataset.storyIndex)].id === openedId);
            (trigger.isConnected ? trigger : replacement || storySummary).focus();
        }, { once: true });
        document.body.append(viewer);
        showCurrentStory();
        viewer.showModal();
        close.focus();
    }

    async function refreshStories() {
        const request = ++storyRequest;
        const stories = await campusApi("stories");
        if (request !== storyRequest) return;
        storyItems = stories;
        const present = new Set(storyItems.map(story => story.id));
        for (const id of openedStories) {
            if (!present.has(id)) openedStories.delete(id);
        }
        storiesList.querySelectorAll("[data-story-index]").forEach(card => card.remove());
        storiesList.append(...storyItems.map(renderStory));
        updateStoryRings();
    }
    refreshStories().catch(campusError);
    storySummary.parentElement.addEventListener("toggle", () => {
        if (storySummary.parentElement.open) refreshStories().catch(campusError);
    });

    storyUpload?.addEventListener("change", () => {
        const file = storyUpload.files[0];
        // Allow the same file to be selected again.
        storyUpload.value = "";
        if (!file) return;
        if (file.size > 5_000_000 || !/^(image|video)\//.test(file.type)) {
            campusError(new Error("Choose a photo or video smaller than 5 MB."));
            return;
        }
        const dialog = document.createElement("dialog");
        dialog.className = "composer-modal story-composer";
        dialog.setAttribute("aria-labelledby", "storyComposerTitle");
        const title = document.createElement("h2");
        title.id = "storyComposerTitle";
        title.textContent = "Preview your story";
        const isVideo = file.type.startsWith("video/");
        const preview = document.createElement(isVideo ? "video" : "img");
        const source = URL.createObjectURL(file);
        preview.src = source;
        preview.className = "composer-preview-media";
        if (isVideo) { preview.controls = true; preview.playsInline = true; }
        else preview.alt = "Story preview";
        const caption = document.createElement("textarea");
        caption.setAttribute("aria-label", "Story caption");
        caption.placeholder = "Add a caption (optional)";
        caption.maxLength = 250;
        caption.rows = 2;
        const actions = document.createElement("div");
        actions.className = "auth-actions";
        actions.append(campusButton("Share story", async () => {
            await campusApi("stories", { file: await campusUpload(file), caption: caption.value });
            dialog.close();
            await refreshStories();
        }), campusButton("Cancel", () => dialog.close()));
        dialog.append(title, preview, caption, actions);
        addEmojiPicker(caption);
        dialog.addEventListener("close", () => {
            URL.revokeObjectURL(source);
            dialog.remove();
        }, { once: true });
        document.body.appendChild(dialog);
        dialog.showModal();
    });

    document.getElementById("createPostBtn")
        ?.addEventListener("click", () => openComposer());
    document.querySelector("[data-create-post]")?.addEventListener("click", () => openComposer());
    document.getElementById("composerPrompt")
        ?.addEventListener("click", () => openComposer());

    document.getElementById("photoPostBtn")
        ?.addEventListener("click", () => openComposer());

    document.getElementById("pollBtn")
        ?.addEventListener("click", () => openComposer("poll"));

    document.getElementById("confessionBtn")
        ?.addEventListener("click", () => openComposer("confession"));

});

/* ==============================================================
   CAMPORA NIGERIA - 12 CORE PLATFORM MODULES CONTROLLER
   Home, Explore, Search, Reels, Live, Communities, Messages,
   Saved, Opportunities, Notifications, My Profile, Settings
================================================================= */

document.addEventListener("DOMContentLoaded", () => {
    // ---------- NAVIGATION CONTROLLER (ALL 12 TABS) ----------
    const navLinks = document.querySelectorAll("[data-nav]");
    const tabPages = document.querySelectorAll(".tab-page");
    const menuButton = document.querySelector(".mobile-menu-button");
    const campusNavigation = document.getElementById("campusNavigation");

    menuButton.addEventListener("click", () => {
        const expanded = menuButton.getAttribute("aria-expanded") === "true";
        menuButton.setAttribute("aria-expanded", String(!expanded));
    });

    menuButton.closest(".sidebar").addEventListener("keydown", event => {
        if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
            menuButton.setAttribute("aria-expanded", "false");
            menuButton.focus();
        }
    });

    document.addEventListener("click", event => {
        if (!menuButton.closest(".sidebar").contains(event.target)) {
            menuButton.setAttribute("aria-expanded", "false");
        }
    });

    function switchTab(targetName) {
        if (!targetName) return;

        if (menuButton.getAttribute("aria-expanded") === "true") {
            menuButton.setAttribute("aria-expanded", "false");
            if (campusNavigation.contains(document.activeElement) && menuButton.offsetWidth) {
                menuButton.focus();
            }
        }

        tabPages.forEach(page => {
            page.classList.remove("active");
        });

        const targetPage = document.getElementById(`tab-${targetName}`);
        if (targetPage) {
            targetPage.classList.add("active");
            window.scrollTo({ top: 0 });
        }

        navLinks.forEach(link => {
            if (link.dataset.nav === targetName) {
                link.classList.add("active");
                if (!link.classList.contains("logo")) link.setAttribute("aria-current", "page");
            } else {
                link.classList.remove("active");
                link.removeAttribute("aria-current");
            }
        });

        refreshCampusOperations(targetName);

        // Trigger tab-specific refresh
        if (targetName === "profile") {
            refreshProfileView().catch(campusError);
        } else if (targetName === "search") {
            loadSearch().catch(campusError);
        } else if (targetName === "saved") {
            renderSavedBookmarks().catch(campusError);
        } else if (targetName === "reels") {
            loadReels().catch(campusError);
        } else if (targetName === "messages") {
            loadStudents().catch(campusError);
        } else if (targetName === "settings") {
            loadPeoplePreferences().catch(campusError);
        } else if (targetName === "live") {
            showMessages("campus-live", liveChatMessages, true).catch(campusError);
        } else if (targetName === "communities") {
            loadMemberships().catch(campusError);
        } else if (targetName === "notifications") {
            loadNotifications().catch(campusError);
        } else if (targetName === "home") {
            window.refreshCampusFeed().catch(campusError);
        }
    }

    navLinks.forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            const tabName = link.dataset.nav;
            switchTab(tabName);
        });
    });

    document.getElementById("sidebarProfileTrigger")?.addEventListener("click", () => {
        switchTab("profile");
    });

    // ---------- SEARCH MODULE ----------
    const searchInput = document.getElementById("mainSearchInput");
    const searchHeader = document.getElementById("searchResultsHeader");
    const searchGrid = document.getElementById("searchResultsContainer");
    const searchFilterChips = document.querySelectorAll("#tab-search .filter-chip");
    let activeSearchFilter = "all";

    let searchableData = [];

    const exploreTabs = [...document.querySelectorAll("[data-explore-panel]")];
    exploreTabs.forEach(button => button.addEventListener("click", () => {
        for (const tab of exploreTabs) {
            tab.setAttribute("aria-pressed", String(tab === button));
            document.getElementById(tab.dataset.explorePanel).hidden = tab !== button;
        }
    }));
    const exploreSearch = document.getElementById("exploreSearchForm");
    exploreSearch.addEventListener("submit", event => {
        event.preventDefault();
        activeSearchFilter = "all";
        searchFilterChips.forEach(chip => chip.classList.toggle("active", chip.dataset.filter === "all"));
        searchInput.value = exploreSearch.elements.query.value;
        switchTab("search");
        searchInput.focus({ preventScroll: true });
    });

    async function loadSearch() {
        const [posts, listings] = await Promise.all([campusApi("feed"), campusApi("listings")]);
        searchableData = [
            ...posts.map(post => ({ type: "posts", name: post.text || "Media post", subtitle: post.author, tag: "Post", href: "/?post=" + encodeURIComponent(post.id) })),
            ...[...document.querySelectorAll(".community-title")].map(title => ({ type: "communities", name: title.textContent, subtitle: "Anchor University", tag: "Community" })),
            ...listings.filter(listing => listing.kind === "opportunity").map(listing => ({ type: "opportunities", name: listing.title, subtitle: listing.details, tag: "Opportunity" }))
        ];
        renderSearchResults(searchInput.value);
    }

    let searchGeneration = 0;
    async function renderSearchResults(query = "") {
        if (!searchGrid) return;
        const generation = ++searchGeneration;
        const q = query.toLowerCase().trim();
        const students = q.length >= 2 && ["all", "students"].includes(activeSearchFilter)
            ? await campusApi("students?name=" + encodeURIComponent(q)).catch(error => {
                if (generation === searchGeneration) campusError(error);
                return [];
            }) : [];
        if (generation !== searchGeneration) return;
        const filtered = searchableData.filter(item => {
            const matchesType = (activeSearchFilter === "all" || item.type === activeSearchFilter);
            const matchesQuery = !q || item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
            return matchesType && matchesQuery;
        });
        filtered.unshift(...students.map(student => ({
            student, name: student.name, subtitle: student.department || "Anchor University", tag: "Student",
            href: "/profile.html?id=" + encodeURIComponent(student.id)
        })));

        searchGrid.replaceChildren();

        if (filtered.length === 0) {
            searchGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--muted);">
                    
                    <p style="margin-top: 10px;"></p>
                </div>
            `;
            searchGrid.querySelector("p").textContent = q ? `No campus results found for "${query}".` : "Enter a display name to find a student.";
            return;
        }

        filtered.forEach(item => {
            const card = document.createElement("div");
            card.className = "search-result-card";
            const content = document.createElement("div");
            const title = document.createElement(item.href ? "a" : "strong");
            title.textContent = item.name;
            if (item.href) {
                title.href = item.href;
                title.className = "post-profile-link";
            }
            const description = document.createElement("p");
            description.textContent = item.tag + " · " + item.subtitle;
            content.append(title, description);
            card.append(content);
            if (item.student) card.append(campusButton("Open in Messages", () => {
                document.querySelector(".messages-search-bar input").value = item.student.name;
                peer = item.student.id;
                switchTab("messages");
            }));
            searchGrid.appendChild(card);
        });

        if (searchHeader) {
            searchHeader.textContent = q ? `Results for "${query}" (${filtered.length})` : "Campus search";
        }
    }

    searchInput?.addEventListener("input", () => {
        renderSearchResults(searchInput.value);
    });

    document.getElementById("executeSearchBtn")?.addEventListener("click", () => {
        renderSearchResults(searchInput?.value || "");
    });

    searchFilterChips.forEach(chip => {
        chip.addEventListener("click", () => {
            searchFilterChips.forEach(c => c.classList.remove("active"));
            chip.classList.add("active");
            activeSearchFilter = chip.dataset.filter || "all";
            renderSearchResults(searchInput?.value || "");
        });
    });

    async function loadReels() {
        const posts = await campusApi("feed?media=video");
        const reels = document.getElementById("reelsFeed");
        reels.replaceChildren(...posts.map(post => window.renderCampusPost(post, true)));
        if (!posts.length) reels.textContent = "Video posts from campus will appear here.";
    }

    const chatMessagesArea = document.getElementById("chatMessagesArea");
    const chatSendForm = document.getElementById("chatSendForm");
    const liveChatForm = document.getElementById("liveChatForm");
    const liveChatMessages = document.getElementById("liveChatMessages");
    let peer = null;
    const requestedPeer = new URLSearchParams(location.search).get("message");
    if (requestedPeer) peer = requestedPeer;
    let chatState = "";
    let directoryVersion = 0;
    let directorySignature = "";
    const chatRelationship = document.getElementById("chatRelationship");
    const studentSearch = document.querySelector(".messages-search-bar input");
    document.getElementById("newMessageButton").addEventListener("click", () => studentSearch.focus());
    const messagesBox = document.querySelector(".messages-box");
    document.getElementById("chatBackButton").addEventListener("click", () => {
        peer = null;
        ++directoryVersion;
        chatState = "";
        messagesBox.classList.remove("thread-open");
        showRelationship(null);
        studentSearch.focus();
    });
    function sizeChatViewport() {
        const viewport = window.visualViewport;
        document.documentElement.style.setProperty("--chat-height", (viewport?.height || window.innerHeight) + "px");
        document.documentElement.style.setProperty("--chat-top", (viewport?.offsetTop || 0) + "px");
    }
    sizeChatViewport();
    window.visualViewport?.addEventListener("resize", sizeChatViewport);
    window.visualViewport?.addEventListener("scroll", sizeChatViewport);

    function showRelationship(student) {
        const signature = JSON.stringify(student && [student.id, student.followed, student.followsYou, student.messagesRemaining]);
        if (chatState === signature) return;
        chatState = signature;
        chatRelationship.replaceChildren();
        chatMessagesArea.replaceChildren();
        delete chatMessagesArea.dataset.messageSnapshot;
        messagesBox.classList.toggle("thread-open", Boolean(student));
        chatSendForm.hidden = !student?.canMessage;
        document.getElementById("activeChatName").textContent = student?.name || "Choose a conversation";
        document.getElementById("activeChatAvatar").textContent = student?.name[0] || "";
        document.getElementById("activeChatAvatar").hidden = !student;
        document.getElementById("activeChatHandle").textContent = student?.username ? "@" + student.username : "";
        if (!student) return;
        const message = document.createElement("p");
        message.textContent = student.followed && student.followsYou ? "You follow each other. Messaging is unlocked."
            : student.followed ? student.messagesRemaining + " message requests remaining until they follow you back."
            : student.followsYou ? "Follow back to reply and unlock the conversation."
            : "Follow this person to send up to five message requests.";
        chatRelationship.append(message);
        chatRelationship.append(campusButton(student.followed ? "Unfollow" : student.followsYou ? "Follow back" : "Follow", async () => {
            await campusApi("follow", { peer: student.id, enabled: !student.followed });
            await loadStudents();
        }));
        chatRelationship.append(campusButton("Block", async () => {
            if (!window.confirm("Block " + student.name + " and remove your connection?")) return;
            await campusApi("people-preferences", { peer: student.id, kind: "block", enabled: true });
            await loadStudents();
        }));
    }

    async function showMessages(recipient, container, live = false) {
        const messages = await campusApi("messages?peer=" + encodeURIComponent(recipient));
        if (!live && recipient !== peer) return;
        const nearEnd = container.scrollHeight - container.scrollTop - container.clientHeight < 60;
        const snapshot = JSON.stringify(messages);
        if (container.dataset.messageSnapshot === snapshot || container.querySelector(".message-editor")) return;
        container.dataset.messageSnapshot = snapshot;
        container.replaceChildren(...messages.map(message => {
            const bubble = document.createElement("div");
            bubble.dataset.messageId = message.id;
            bubble.className = live ? "live-chat-msg" : "chat-bubble " + (message.own ? "outgoing" : "incoming");
            const content = document.createElement("span");
            content.className = "message-body";
            content.textContent = message.deleted ? "Message deleted" : live ? message.author + ": " + message.text : message.text;
            bubble.append(content);
            if (message.created) {
                const time = document.createElement("time");
                time.className = "message-time";
                time.dateTime = new Date(message.created).toISOString();
                time.textContent = new Date(message.created).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                bubble.append(time);
            }
            if (message.edited && !message.deleted) {
                const label = document.createElement("small");
                label.className = "message-edited";
                label.textContent = "Edited";
                bubble.append(label);
            }
            if (!live && !message.own && !message.deleted) {
                if (message.reported) {
                    const feedback = document.createElement("small");
                    feedback.textContent = "Reported";
                    bubble.append(feedback);
                } else {
                    bubble.append(campusButton("Report message", () => openMessageReport(message, async () => {
                        delete container.dataset.messageSnapshot;
                        await showMessages(recipient, container, live);
                    })));
                }
            }
            if (message.own && !message.deleted) {
                const controls = document.createElement("div");
                controls.className = "message-actions";
                const options = document.createElement("details");
                options.className = "message-options";
                const summary = document.createElement("summary");
                summary.textContent = "Options";
                summary.setAttribute("aria-label", "Message options");
                options.append(summary, controls);
                controls.append(campusButton("Edit", () => {
                    if (bubble.querySelector(".message-editor")) return;
                    const editor = document.createElement("div");
                    editor.className = "message-editor";
                    const input = document.createElement("textarea");
                    input.value = message.text;
                    input.maxLength = 2000;
                    input.setAttribute("aria-label", "Edit message");
                    const feedback = document.createElement("p");
                    feedback.setAttribute("role", "alert");
                    editor.append(input, campusButton("Save", async () => {
                        try {
                            await campusApi("message-edit", { id: message.id, text: input.value });
                            editor.remove();
                            delete container.dataset.messageSnapshot;
                            await showMessages(recipient, container, live);
                        } catch (error) { feedback.textContent = error.message; }
                    }), campusButton("Cancel", () => editor.remove()), feedback);
                    bubble.append(editor);
                    addEmojiPicker(input);
                    input.focus();
                }), campusButton("Delete", async () => {
                    if (!window.confirm("Delete this message for everyone?")) return;
                    await campusApi("message-delete", { id: message.id });
                    delete container.dataset.messageSnapshot;
                    await showMessages(recipient, container, live);
                }));
                bubble.append(options);
            }
            return bubble;
        }));
        if (nearEnd) container.scrollTop = container.scrollHeight;
    }

    async function loadStudents() {
        const version = ++directoryVersion;
        const query = studentSearch.value.trim();
        const [contacts, matches] = await Promise.all([
            campusApi("students?contacts=1"),
            query.length >= 2 ? campusApi("students?name=" + encodeURIComponent(query)) : []
        ]);
        if (version !== directoryVersion) return;
        const knownStudents = new Map(contacts.map(student => [student.id, student]));
        const students = query.length >= 2 ? matches.map(student => knownStudents.get(student.id) || student) : contacts;
        if (requestedPeer && peer === requestedPeer && !students.some(student => student.id === peer)) {
            try {
                const profile = await campusApi("profile?id=" + encodeURIComponent(peer));
                if (version !== directoryVersion) return;
                students.push(profile);
            } catch {
                if (version === directoryVersion) peer = null;
            }
        }
        const selected = students.find(student => student.id === peer) || knownStudents.get(peer);
        showRelationship(selected);
        const signature = JSON.stringify([peer, students, query]);
        if (directorySignature === signature) {
            if (selected && (selected.followed || selected.followsYou)) await showMessages(selected.id, chatMessagesArea);
            return;
        }
        directorySignature = signature;
        const list = document.getElementById("chatThreadList");
        list.replaceChildren(...students.map(student => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "chat-thread-item";
                const avatar = document.createElement("span");
                avatar.className = "avatar";
                avatar.setAttribute("aria-hidden", "true");
                avatar.textContent = student.name.slice(0, 1).toUpperCase();
                const info = document.createElement("span");
                info.className = "chat-thread-info";
                const heading = document.createElement("span");
                heading.className = "chat-thread-name";
                const name = document.createElement("strong");
                name.textContent = student.name;
                heading.append(name);
                if (student.latest) {
                    const time = document.createElement("time");
                    const date = new Date(student.latest.at);
                    time.dateTime = date.toISOString();
                    time.textContent = date.toLocaleDateString([], { month: "short", day: "numeric" });
                    heading.append(time);
                }
                const detail = document.createElement("span");
                detail.className = "chat-last-msg";
                detail.textContent = student.latest ? (student.latest.own ? "You: " : "") + (student.latest.text || "Message deleted")
                    : student.username ? "@" + student.username : student.department || "Anchor University";
                info.append(heading, detail);
                if (student.followsYou && !student.followed) {
                    const request = document.createElement("small");
                    request.className = "chat-request-tag";
                    request.textContent = "Message request";
                    info.append(request);
                }
                button.append(avatar, info);
                button.classList.toggle("active", peer === student.id);
                button.addEventListener("click", () => {
                    peer = student.id;
                    list.querySelector(".active")?.classList.remove("active");
                    button.classList.add("active");
                    showRelationship(student);
                    if (student.followed || student.followsYou) showMessages(peer, chatMessagesArea).catch(campusError);
                });
                return button;
            }));
        if (!students.length) {
            const empty = document.createElement("div");
            empty.className = "section-empty";
            empty.setAttribute("role", "status");
            const title = document.createElement("strong");
            title.textContent = query.length >= 2 ? "No matching students" : "No conversations yet";
            const help = document.createElement("p");
            help.textContent = query.length >= 2 ? "Try a different name or username." : "Search for a student above. Follow them to start a message request.";
            empty.append(title, help);
            list.append(empty);
        }
        if (selected && (selected.followed || selected.followsYou)) await showMessages(selected.id, chatMessagesArea);
    }
    let studentSearchTimer;
    studentSearch.addEventListener("input", () => {
        clearTimeout(studentSearchTimer);
        studentSearchTimer = setTimeout(() => loadStudents().catch(campusError), 250);
    });

    async function loadPeoplePreferences() {
        const preferences = await campusApi("people-preferences");
        const list = document.getElementById("peoplePreferences");
        list.replaceChildren(...preferences.map(person => {
            const row = listingRow({ title: person.name || person.username || "Campora account", details: person.kind === "block" ? "Blocked" : "Posts muted" });
            row.append(campusButton(person.kind === "block" ? "Unblock" : "Show posts again", async () => {
                await campusApi("people-preferences", { peer: person.id, kind: person.kind, enabled: false });
                await loadPeoplePreferences();
            }));
            return row;
        }));
        if (!preferences.length) list.textContent = "No muted or blocked accounts.";
    }

    function connectChat(form, input, recipient, container, live) {
        form.addEventListener("submit", event => {
            event.preventDefault();
            const to = recipient();
            if (!to) return;
            campusAction(form.querySelector('[type="submit"]'), async () => {
                await campusApi("messages", { peer: to, text: input.value });
                if (live || to === peer) form.reset();
                await showMessages(to, container, live);
                container.scrollTop = container.scrollHeight;
                if (!live) await loadStudents();
            });
        });
    }
    chatSendForm.hidden = true;
    document.getElementById("chatMessageInput").addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !matchMedia("(pointer: coarse)").matches) {
            event.preventDefault();
            chatSendForm.requestSubmit(chatSendForm.querySelector('[type="submit"]'));
        }
    });
    addEmojiPicker(document.getElementById("chatMessageInput"));
    addEmojiPicker(document.getElementById("liveChatInput"));
    connectChat(chatSendForm, document.getElementById("chatMessageInput"), () => peer, chatMessagesArea, false);
    connectChat(liveChatForm, document.getElementById("liveChatInput"), () => "campus-live", liveChatMessages, true);

    const membershipButtons = [...document.querySelectorAll(".join-community-btn")];
    function showMembership(button, joined) {
        button.classList.toggle("joined", joined);
        button.textContent = joined ? "Leave" : "Join";
    }
    async function loadMemberships() {
        const [groups, rankings] = await Promise.all([campusApi("memberships"), campusApi("leaderboard")]);
        membershipButtons.forEach(button => {
            const name = button.dataset.community;
            const count = rankings.find(group => group.name === name)?.members || 0;
            button.closest(".community-card").querySelector(".community-stats").textContent = count + (count === 1 ? " member" : " members");
            showMembership(button, groups.includes(name));
        });
    }
    membershipButtons.forEach(button => button.addEventListener("click", () => campusAction(button, async () => {
        const result = await campusApi("memberships", {
            group: button.dataset.community, joined: !button.classList.contains("joined")
        });
        showMembership(button, result.joined);
        await loadMemberships();
    })));

    async function renderSavedBookmarks() {
        const posts = await campusApi("saved");
        const container = document.getElementById("savedItemsContainer");
        container.replaceChildren(...posts.map(post => window.renderCampusPost(post, true)));
        if (!posts.length) container.textContent = "Saved posts will appear here.";
    }

    async function loadNotifications() {
        const notifications = await campusApi("notifications");
        const container = document.getElementById("campusNotifications");
        function item(text, unread) {
            const row = document.createElement("p");
            row.className = "notification-item" + (unread ? " unread" : "");
            row.textContent = text;
            return row;
        }
        container.replaceChildren(...notifications.items.map(notification => {
            const row = document.createElement("a");
            row.className = "notification-item" + (notification.unread ? " unread" : "");
            row.href = notification.href;
            const actions = { follow: " followed you", repost: " reposted your post", like: " liked your post", comment: " commented on your post", "message-request": " sent you a message request", message: " sent you a message" };
            row.textContent = notification.author + actions[notification.kind];
            const time = document.createElement("time");
            time.dateTime = new Date(notification.created).toISOString();
            time.textContent = new Date(notification.created).toLocaleString();
            row.append(time);
            return row;
        }));
        if (!notifications.items.length) container.append(item("New follows, reposts and messages will appear here.", false));
        updateNotificationBadges(notifications.unreadCount);
    }
    function updateNotificationBadges(count) {
        document.querySelectorAll("[data-notification-count]").forEach(badge => {
            badge.hidden = !count;
            badge.textContent = count > 99 ? "99+" : String(count);
            badge.setAttribute("aria-label", count + " unread notifications");
        });
    }
    async function refreshNotificationCount() {
        if (document.hidden) return;
        if (document.getElementById("tab-notifications").classList.contains("active")) return loadNotifications();
        const result = await campusApi("notifications");
        updateNotificationBadges(result.unreadCount);
    }
    refreshNotificationCount().catch(campusError);
    setInterval(() => refreshNotificationCount().catch(() => {}), 15000);
    const markRead = document.getElementById("markAllReadBtn");
    markRead.addEventListener("click", () => campusAction(markRead, async () => {
        await campusApi("notifications", {});
        await loadNotifications();
    }));

    let refreshingChat = false;
    async function refreshOpenChat() {
        if (document.hidden) return;
        if (refreshingChat) return;
        refreshingChat = true;
        try {
            if (document.getElementById("tab-messages").classList.contains("active")) {
                await loadStudents();
            } else if (document.getElementById("tab-live").classList.contains("active")) {
                await showMessages("campus-live", liveChatMessages, true);
            }
        } catch (error) {
            campusError(error);
        } finally {
            refreshingChat = false;
        }
    }
    setInterval(refreshOpenChat, 2500);
    document.addEventListener("visibilitychange", refreshOpenChat);
    window.addEventListener("online", refreshOpenChat);

    // ---------- MY PROFILE & SETTINGS SYNC ----------
    const CAMPUS_NAME = "Anchor University, Lagos";
    const DEFAULT_PICTURE = "/favicon.png";
    let profile = {};

    async function refreshProfileView() {
        profile = await campusApi("profile");
        const name = profile.name || "Your Name";
        const dept = profile.department || "Department not set";
        const bio = profile.bio || "";
        const picture = profile.picture || DEFAULT_PICTURE;

        const elName = document.getElementById("socialProfileName");
        const elUsername = document.getElementById("socialProfileUsername");
        const elBio = document.getElementById("socialProfileBio");
        const elCampus = document.getElementById("socialProfileCampus");
        const elDept = document.getElementById("socialProfileDepartment");
        const elPic = document.getElementById("socialProfilePicture");

        if (elName) elName.textContent = name;
        if (elUsername) {
            elUsername.textContent = profile.username ? "@" + profile.username : "";
        }
        if (elBio) elBio.textContent = bio;
        if (elCampus) elCampus.textContent = CAMPUS_NAME;
        if (elDept) elDept.textContent = dept;
        if (elPic) elPic.src = picture;
        document.getElementById("profileFollowingCount").textContent = Number(profile.following).toLocaleString();
        document.getElementById("profileFollowersCount").textContent = Number(profile.followers).toLocaleString();
        document.getElementById("profileLikesCount").textContent = Number(profile.likes).toLocaleString();

        // Also update sidebar widget
        const sbName = document.getElementById("sidebarStudentName");
        const sbCampus = document.getElementById("sidebarStudentCampus");
        const sbAvatar = document.getElementById("sidebarAvatar");
        if (sbName) sbName.textContent = name;
        if (sbCampus) sbCampus.textContent = CAMPUS_NAME;
        if (sbAvatar) sbAvatar.textContent = name.charAt(0).toUpperCase();

        if (document.getElementById("tab-profile").classList.contains("active")) await renderProfilePosts();
    }

    const profileTabs = [...document.querySelectorAll("[data-profile-tab]")];
    let profileTab = "posts";
    let profileRequest = 0;

    async function renderProfilePosts() {
        const request = ++profileRequest;
        const selected = profileTab;
        const posts = await campusApi(selected === "saved" ? "saved" : "my-posts");
        if (request !== profileRequest) return;
        const filtered = selected === "media" ? posts.filter(post => post.file) : posts;
        const container = document.getElementById("studentProfilePosts");
        container.replaceChildren(...filtered.map(post => window.renderCampusPost(post, true)));
        if (!filtered.length) {
            const empty = document.createElement("p");
            empty.textContent = { posts: "You haven’t published any named posts yet.", media: "Your photo and video posts will appear here.", saved: "You haven’t saved any posts yet." }[selected];
            container.append(empty);
        }
    }

    for (const button of profileTabs) {
        button.setAttribute("aria-pressed", String(button.dataset.profileTab === profileTab));
        button.addEventListener("click", () => {
            profileTab = button.dataset.profileTab;
            profileTabs.forEach(tab => {
                tab.classList.toggle("active", tab === button);
                tab.setAttribute("aria-pressed", String(tab === button));
            });
            renderProfilePosts().catch(campusError);
        });
    }

    // Modal Profile Editor
    const profileModal = document.getElementById("profileModal");
    const editBtn = document.getElementById("editSocialProfileBtn");
    const closeProfileBtn = document.getElementById("closeProfileBtn");
    const profileForm = document.getElementById("profileForm");

    editBtn?.addEventListener("click", () => {
        if (!profileModal) return;
        const inName = document.getElementById("profileName");
        const inDept = document.getElementById("profileDepartment");
        const inBio = document.getElementById("profileBio");

        if (inName) inName.value = profile.name || "";
        if (inDept) inDept.value = profile.department || "";
        if (inBio) inBio.value = profile.bio || "";
        document.getElementById("profilePicturePreview").src = profile.picture || DEFAULT_PICTURE;

        profileModal.hidden = false;
        document.body.style.overflow = "hidden";
        inName.focus();
    });

    function closeProfileEditor() {
        profileModal.hidden = true;
        document.body.style.overflow = "";
        editBtn.focus();
    }

    closeProfileBtn?.addEventListener("click", closeProfileEditor);
    profileModal?.addEventListener("keydown", event => {
        if (event.key === "Escape") closeProfileEditor();
    });

    profileForm?.addEventListener("submit", event => {
        event.preventDefault();
        const inName = document.getElementById("profileName");
        const inDept = document.getElementById("profileDepartment");
        const inBio = document.getElementById("profileBio");

        const updated = {
            name: inName?.value.trim() || "Your Name",
            campus: CAMPUS_NAME,
            department: inDept.value.trim(),
            bio: inBio?.value.trim() || "Welcome to my Campora profile!",
            file: document.getElementById("profilePictureInput").files[0]
        };

        campusAction(profileForm.querySelector('[type="submit"]'), async () => {
            await campusApi("profile", { ...updated, file: await campusUpload(updated.file) });
            profileForm.reset();
            closeProfileEditor();
            await refreshProfileView();
        });
    });

    // Dark Mode Toggle in Settings
    const darkModeToggle = document.getElementById("darkModeToggle");
    darkModeToggle?.addEventListener("change", () => {
        if (darkModeToggle.checked) {
            document.body.classList.add("dark-mode");
            localStorage.setItem((window.camporaAccountId + ":camporaDarkMode"), "true");
        } else {
            document.body.classList.remove("dark-mode");
            localStorage.setItem((window.camporaAccountId + ":camporaDarkMode"), "false");
        }
    });

    const useDarkMode = localStorage.getItem(window.camporaAccountId + ":camporaDarkMode") !== "false";
    document.body.classList.toggle("dark-mode", useDarkMode);
    if (darkModeToggle) darkModeToggle.checked = useDarkMode;

    // Initial view sync
    if (new URLSearchParams(location.search).has("notifications")) switchTab("notifications");
    else if (requestedPeer) switchTab("messages");
    else if (window.location.hash === "#profile") switchTab("profile");
    else refreshProfileView().catch(campusError);
});
