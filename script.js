
"use strict";

/* آدرس بک‌اند */
const API_URL = "http://127.0.0.1:8000";

const TOKEN_KEY = "gb_token";
const USER_KEY = "gb_user";

let siteContent = {
    services: [],
    products: [],
    projects: [],
    settings: {}
};

let authMode = "login";
let currentAdminTab = "products";
let editingItemId = null;
let uploadedItemImage = "";
let uploadedLogo = "";
let uploadedHero = "";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function getUser() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
        return null;
    }
}

function isAdmin() {
    const user = getUser();
    return !!user && (
        user.role === "admin" ||
        user.is_admin === true ||
        user.isAdmin === true
    );
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function imageUrl(value) {
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith("/")) return API_URL + value;
    return API_URL + "/" + value;
}

async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };

    if (getToken()) {
        headers.Authorization = "Bearer " + getToken();
    }

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(API_URL + path, {
        ...options,
        headers
    });

    const text = await response.text();
    let data = {};

    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { detail: text };
    }

    if (!response.ok) {
        throw new Error(data.detail || data.message || "خطا در ارتباط با سرور");
    }

    return data;
}

function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add("open");
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove("open");
}

/* منوی موبایل و دکمه‌های عمومی */
function setupNavigation() {
    $("#menuToggle")?.addEventListener("click", () => {
        $("#mainNav")?.classList.toggle("open");
    });

    $$("#mainNav a").forEach(link => {
        link.addEventListener("click", () => {
            $("#mainNav")?.classList.remove("open");
        });
    });

    $("#searchButton")?.addEventListener("click", () => {
        $("#searchPanel")?.classList.toggle("open");
        $("#searchInput")?.focus();
    });

    $("#backToTop")?.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    window.addEventListener("scroll", () => {
        $("#backToTop")?.classList.toggle("show", window.scrollY > 400);

        const sections = $$("main section[id]");
        let current = "home";

        sections.forEach(section => {
            if (window.scrollY >= section.offsetTop - 150) {
                current = section.id;
            }
        });

        $$("#mainNav a").forEach(link => {
            link.classList.toggle(
                "active",
                link.getAttribute("href") === "#" + current
            );
        });
    });

    $$("[data-close]").forEach(button => {
        button.addEventListener("click", () => {
            closeModal(button.dataset.close + "Modal");
        });
    });

    $("#loginButton")?.addEventListener("click", () => {
        if (getUser()) {
            renderAccount();
            openModal("accountModal");
        } else {
            setAuthMode("login");
            openModal("authModal");
        }
    });
}

/* نمایش اطلاعات کارت‌ها */
function renderItems(items, kind) {
    const grid = document.getElementById(kind + "Grid");
    if (!grid) return;

    if (!Array.isArray(items) || items.length === 0) {
        const defaults = {
            services: [
                ["جوشکاری", "انجام انواع عملیات جوشکاری صنعتی و سازه‌ای"],
                ["برشکاری", "برش قطعات فلزی با دقت و کیفیت مناسب"],
                ["ساخت سازه‌های فلزی", "طراحی و ساخت انواع سازه‌های فلزی"],
                ["ساخت پایه‌های بلند", "ساخت پایه‌های بلند و تجهیزات مرتبط"],
                ["ساخت پایه چراغ", "ساخت پایه چراغ و سازه‌های روشنایی"],
                ["رنگ‌آمیزی صنعتی", "اجرای پوشش و رنگ‌آمیزی قطعات صنعتی"],
                ["طراحی و نقشه‌کشی صنعتی", "تهیه نقشه و طراحی فنی پروژه‌های صنعتی"]
            ],
            products: [
                ["سازه‌های فلزی", "انواع سازه‌های فلزی صنعتی"],
                ["پایه‌های بلند", "پایه‌های بلند فلزی"],
                ["پایه چراغ", "انواع پایه چراغ فلزی"]
            ],
            projects: [
                ["پروژه‌های صنعتی", "نمونه‌ای از فعالیت‌های مجموعه"]
            ]
        };

        if (kind === "services") {
            grid.innerHTML = defaults.services.map((item, index) => `
                <article class="service-card">
                    <span class="card-icon">${["⚙", "✂", "▦", "🏗", "💡", "🎨", "📐"][index]}</span>
                    <h3>${escapeHTML(item[0])}</h3>
                    <p>${escapeHTML(item[1])}</p>
                </article>
            `).join("");
        } else {
            grid.innerHTML = defaults[kind].map(item => `
                <article class="${kind === "products" ? "product-card" : "project-card"}">
                    <div class="product-placeholder">▦</div>
                    <div class="card-body">
                        <h3>${escapeHTML(item[0])}</h3>
                        <p>${escapeHTML(item[1])}</p>
                    </div>
                </article>
            `).join("");
        }
        return;
    }

    grid.innerHTML = items.map((item, index) => {
        const title = item.title || item.name || "بدون عنوان";
        const description = item.description || item.details || "";
        const image = imageUrl(item.image || item.image_url);
        const id = item.id ?? item._id ?? index;

        if (kind === "services") {
            return `
                <article class="service-card">
                    <span class="card-icon">⚙</span>
                    <h3>${escapeHTML(title)}</h3>
                    <p>${escapeHTML(description)}</p>
                </article>
            `;
        }

        return `
            <article class="${kind === "products" ? "product-card" : "project-card"}"
                data-detail-kind="${kind}" data-detail-id="${escapeHTML(id)}">
                ${image
                    ? `<img class="${kind === "products" ? "product-image" : "project-image"}" src="${escapeHTML(image)}" alt="${escapeHTML(title)}" loading="lazy">`
                    : `<div class="product-placeholder">▦</div>`
                }
                <div class="card-body">
                    <h3>${escapeHTML(title)}</h3>
                    <p>${escapeHTML(description)}</p>
                    <span class="card-more">مشاهده جزئیات ←</span>
                </div>
            </article>
        `;
    }).join("");

    $$("[data-detail-kind]", grid).forEach(card => {
        card.addEventListener("click", () => {
            showItemDetails(card.dataset.detailKind, card.dataset.detailId);
        });
    });
}

/* صفحه جزئیات محصول و پروژه */
function showItemDetails(kind, id) {
    const items = siteContent[kind] || [];
    const item = items.find((entry, index) =>
        String(entry.id ?? entry._id ?? index) === String(id)
    );

    if (!item) return;

    const title = item.title || item.name || "";
    const description = item.description || item.details || "";
    const image = imageUrl(item.image || item.image_url);
    const price = item.price ? `<p class="detail-meta">قیمت: ${escapeHTML(item.price)}</p>` : "";

    $("#detailContent").innerHTML = `
        ${image ? `<img class="detail-image" src="${escapeHTML(image)}" alt="${escapeHTML(title)}">` : ""}
        <span class="section-tag">${kind === "products" ? "محصول مجموعه" : "نمونه پروژه"}</span>
        <h2>${escapeHTML(title)}</h2>
        <p class="detail-description">${escapeHTML(description)}</p>
        ${price}
        <a class="btn btn-primary" href="#contact" id="detailContact">درخواست اطلاعات بیشتر</a>
    `;

    $("#detailContact")?.addEventListener("click", () => closeModal("detailModal"));
    openModal("detailModal");
}

/* تنظیمات ظاهری */
function applySettings(settings = {}) {
    const root = document.documentElement;
    const mode = settings.theme_mode === "light" ? "light" : "dark";

    root.dataset.theme = mode;

    if (settings.accent) {
        root.style.setProperty("--primary", settings.accent);
    }

    if (settings.background) {
        root.style.setProperty("--bg", settings.background);
    }

    if (settings.hero_title) {
        $("#heroTitle").textContent = settings.hero_title;
    }

    if (settings.hero_description) {
        $("#heroDescription").textContent = settings.hero_description;
    }

    if (settings.phone) $("#contactPhone").textContent = settings.phone;
    if (settings.address) $("#contactAddress").textContent = settings.address;
    if (settings.email) $("#contactEmail").textContent = settings.email;

    if (settings.site_title) {
        document.title = settings.site_title;
    }

    if (settings.hero_image) {
        $(".hero").style.backgroundImage =
            `linear-gradient(90deg, rgba(10,13,16,.91), rgba(10,13,16,.70)), url("${imageUrl(settings.hero_image)}")`;
    }

    if (settings.logo_image) {
        const brand = $(".header .brand");
        if (brand && !brand.querySelector(".custom-logo")) {
            const img = document.createElement("img");
            img.className = "custom-logo";
            img.alt = "لوگوی قلخان باز";
            img.style.cssText = "width:43px;height:43px;object-fit:contain;border-radius:9px";
            brand.prepend(img);
        }

        const logo = $(".header .custom-logo");
        if (logo) logo.src = imageUrl(settings.logo_image);
    }
}

/* دریافت محتوای سایت */
async function loadSiteContent() {
    try {
        const data = await api("/api/content");

        siteContent.services = Array.isArray(data.services) ? data.services : [];
        siteContent.products = Array.isArray(data.products) ? data.products : [];
        siteContent.projects = Array.isArray(data.projects) ? data.projects : [];
        siteContent.settings = data.settings || {};

        renderItems(siteContent.services, "services");
        renderItems(siteContent.products, "products");
        renderItems(siteContent.projects, "projects");
        applySettings(siteContent.settings);
    } catch (error) {
        console.error("خطا در دریافت محتوای سایت:", error);
    }
}

/* جستجوی زنده */
function setupSearch() {
    $("#searchInput")?.addEventListener("input", event => {
        const query = event.target.value.trim().toLowerCase();
        const resultBox = $("#searchResults");

        if (!query) {
            resultBox.innerHTML = "";
            return;
        }

        const allItems = [
            ...siteContent.products.map(item => ({ ...item, kind: "products" })),
            ...siteContent.services.map(item => ({ ...item, kind: "services" })),
            ...siteContent.projects.map(item => ({ ...item, kind: "projects" }))
        ];

        const matches = allItems.filter(item => {
            const title = (item.title || item.name || "").toLowerCase();
            const description = (item.description || "").toLowerCase();
            return title.includes(query) || description.includes(query);
        }).slice(0, 10);

        if (!matches.length) {
            resultBox.innerHTML = `<div class="search-result">موردی پیدا نشد.</div>`;
            return;
        }

        resultBox.innerHTML = matches.map((item, index) => `
            <div class="search-result" data-search-index="${index}">
                <strong>${escapeHTML(item.title || item.name || "")}</strong>
                <small> — ${item.kind === "products" ? "محصول" : item.kind === "services" ? "خدمت" : "پروژه"}</small>
            </div>
        `).join("");

        $$(".search-result[data-search-index]", resultBox).forEach((element, index) => {
            element.addEventListener("click", () => {
                const item = matches[index];

                if (item.kind === "products" || item.kind === "projects") {
                    const list = siteContent[item.kind];
                    const itemId = item.id ?? item._id;
                    if (itemId !== undefined) showItemDetails(item.kind, itemId);
                } else {
                    $("#services").scrollIntoView({ behavior: "smooth" });
                }

                $("#searchPanel").classList.remove("open");
            });
        });
    });
}

/* فرم تماس */
function setupContactForm() {
    $("#contactForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const form = event.currentTarget;
        const message = $("#formMessage");
        const data = Object.fromEntries(new FormData(form).entries());

        message.textContent = "در حال ارسال پیام...";
        message.classList.remove("error");

        try {
            await api("/api/messages", {
                method: "POST",
                body: JSON.stringify(data)
            });

            message.textContent = "پیام شما با موفقیت ارسال شد.";
            form.reset();
        } catch (error) {
            message.textContent = error.message || "ارسال پیام انجام نشد.";
            message.classList.add("error");
        }
    });
}

/* ورود و ثبت‌نام */
function setAuthMode(mode) {
    authMode = mode;
    const register = mode === "register";

    $("#authTitle").textContent = register ? "ایجاد حساب کاربری" : "ورود به حساب کاربری";
    $("#authSubmit").textContent = register ? "ثبت‌نام" : "ورود";
    $("#authNameWrap").classList.toggle("hidden", !register);
    $("#authNameWrap input").required = register;
    $("#authMessage").textContent = "";

    $("#showLogin").classList.toggle("active", !register);
    $("#showRegister").classList.toggle("active", register);
}

function setupAuth() {
    $("#showLogin")?.addEventListener("click", () => setAuthMode("login"));
    $("#showRegister")?.addEventListener("click", () => setAuthMode("register"));

    $("#authForm")?.addEventListener("submit", async event => {
        event.preventDefault();

        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form).entries());
        const message = $("#authMessage");

        message.textContent = "لطفاً صبر کنید...";
        message.classList.remove("error");

        try {
            const endpoint = authMode === "register"
                ? "/api/auth/register"
                : "/api/auth/login";

            const result = await api(endpoint, {
                method: "POST",
                body: JSON.stringify(data)
            });

            if (result.access_token || result.token) {
                localStorage.setItem(TOKEN_KEY, result.access_token || result.token);
            }

            const user = result.user || result;
            localStorage.setItem(USER_KEY, JSON.stringify(user));

            message.textContent = authMode === "register"
                ? "ثبت‌نام انجام شد."
                : "ورود موفقیت‌آمیز بود.";

            setTimeout(() => {
                closeModal("authModal");
                form.reset();
                showLoginStatus();
            }, 500);

        } catch (error) {
            message.textContent = error.message || "عملیات انجام نشد.";
            message.classList.add("error");
        }
    });
}

function showLoginStatus() {
    const user = getUser();
    const button = $("#loginButton");

    if (!user || !getToken()) {
        button.textContent = "ورود / ثبت‌نام";
        return;
    }

    button.textContent = user.name || user.username || "حساب کاربری";
}

function renderAccount() {
    const user = getUser();

    if (!user) return;

    $("#accountContent").innerHTML = `
        <span class="section-tag">حساب کاربری</span>
        <h2>سلام ${escapeHTML(user.name || user.username || "کاربر")}</h2>
        <p class="detail-description">به حساب کاربری خود خوش آمدید.</p>
        ${isAdmin() ? `<button class="btn btn-primary full-width" id="openAdminFromAccount">ورود به پنل مدیریت</button>` : ""}
        <button class="btn btn-outline full-width" id="logoutButton" style="color:var(--text);margin-top:12px">خروج از حساب</button>
    `;

    $("#openAdminFromAccount")?.addEventListener("click", () => {
        closeModal("accountModal");
        openAdminPanel();
    });

    $("#logoutButton")?.addEventListener("click", logout);
}

async function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    closeModal("accountModal");
    closeModal("adminModal");
    showLoginStatus();
}

/* بارگذاری عکس در سرور */
async function uploadImage(file) {
    if (!file) return "";

    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
        throw new Error("فرمت تصویر باید JPG، PNG، WEBP یا GIF باشد.");
    }

    if (file.size > 5 * 1024 * 1024) {
        throw new Error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");
    }

    const formData = new FormData();
    formData.append("file", file);

    const result = await api("/api/admin/upload", {
        method: "POST",
        body: formData
    });

    if (!result.url) {
        throw new Error("آدرس تصویر از سرور دریافت نشد.");
    }

    return result.url;
}

/* پنل مدیریت */
function openAdminPanel() {
    if (!isAdmin()) {
        alert("شما اجازه دسترسی به پنل مدیریت را ندارید.");
        return;
    }

    openModal("adminModal");
    loadAdminTab(currentAdminTab);
}

function setupAdminTabs() {
    $$(".admin-tabs button").forEach(button => {
        button.addEventListener("click", () => {
            currentAdminTab = button.dataset.adminTab;

            $$(".admin-tabs button").forEach(tab => {
                tab.classList.toggle("active", tab === button);
            });

            loadAdminTab(currentAdminTab);
        });
    });
}

async function loadAdminTab(tab) {
    const content = $("#adminContent");
    content.innerHTML = `<p class="admin-note">در حال دریافت اطلاعات...</p>`;

    try {
        if (["products", "services", "projects"].includes(tab)) {
            await renderItemManager(tab);
        } else if (tab === "messages") {
            await renderMessages();
        } else if (tab === "settings") {
            await renderSettingsForm();
        }
    } catch (error) {
        content.innerHTML = `<p class="form-message error">${escapeHTML(error.message)}</p>`;
    }
}

/* مدیریت محصولات، خدمات و پروژه‌ها */
async function renderItemManager(kind) {
    const content = $("#adminContent");
    const labels = {
        products: "محصول",
        services: "خدمت",
        projects: "پروژه"
    };

    const items = await api("/api/admin/" + kind);
    const list = Array.isArray(items) ? items : (items.items || []);

    content.innerHTML = `
        <h3>افزودن یا ویرایش ${labels[kind]}</h3>
        <form class="admin-form" id="itemForm">
            <label>عنوان
                <input name="title" required placeholder="عنوان ${labels[kind]}">
            </label>
            <label>قیمت (اختیاری)
                <input name="price" placeholder="قیمت یا مبلغ">
            </label>
            <label class="wide">توضیحات
                <textarea name="description" rows="3" placeholder="توضیحات ${labels[kind]}"></textarea>
            </label>
            <label class="wide">انتخاب تصویر از کامپیوتر
                <input type="file" id="itemImageFile" accept="image/png,image/jpeg,image/webp,image/gif">
                <span class="admin-note">حداکثر حجم تصویر: ۵ مگابایت</span>
                <img id="itemImagePreview" class="preview-image hidden" alt="پیش‌نمایش تصویر">
            </label>
            <input type="hidden" name="image" value="">
            <div class="wide">
                <button type="submit" class="btn btn-primary" id="itemSaveButton">ذخیره ${labels[kind]}</button>
                <button type="button" class="small-btn" id="cancelItemEdit">پاک کردن فرم</button>
                <p id="gbItemMessage" class="form-message"></p>
            </div>
        </form>

        <h3>فهرست ${labels[kind]}‌ها</h3>
        <div class="admin-list" id="adminItemList"></div>
    `;

    editingItemId = null;
    uploadedItemImage = "";

    const form = $("#itemForm");
    const fileInput = $("#itemImageFile");
    const imagePreview = $("#itemImagePreview");
    const message = $("#gbItemMessage");

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files[0];
        if (!file) return;

        message.textContent = "در حال بارگذاری تصویر...";
        message.classList.remove("error");

        try {
            uploadedItemImage = await uploadImage(file);
            form.elements.image.value = uploadedItemImage;
            imagePreview.src = imageUrl(uploadedItemImage);
            imagePreview.classList.remove("hidden");
            message.textContent = "تصویر با موفقیت بارگذاری شد.";
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
    });

    $("#cancelItemEdit").addEventListener("click", () => {
        form.reset();
        editingItemId = null;
        uploadedItemImage = "";
        imagePreview.classList.add("hidden");
        $("#itemSaveButton").textContent = "ذخیره " + labels[kind];
        message.textContent = "";
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const data = Object.fromEntries(new FormData(form).entries());
        message.textContent = "در حال ذخیره...";
        message.classList.remove("error");

        try {
            if (editingItemId !== null) {
                await api(`/api/admin/${kind}/${encodeURIComponent(editingItemId)}`, {
                    method: "PUT",
                    body: JSON.stringify(data)
                });
            } else {
                await api(`/api/admin/${kind}`, {
                    method: "POST",
                    body: JSON.stringify(data)
                });
            }

            message.textContent = "اطلاعات با موفقیت ذخیره شد.";
            editingItemId = null;
            form.reset();
            uploadedItemImage = "";
            imagePreview.classList.add("hidden");

            await loadSiteContent();
            await renderItemManager(kind);
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
    });

    const listElement = $("#adminItemList");

    if (!list.length) {
        listElement.innerHTML = `<p class="empty-state">هنوز موردی ثبت نشده است.</p>`;
        return;
    }

    listElement.innerHTML = list.map((item, index) => {
        const id = item.id ?? item._id ?? index;
        const title = item.title || item.name || "بدون عنوان";
        const image = imageUrl(item.image || item.image_url);

        return `
            <div class="admin-row">
                <div class="admin-row-info">
                    ${image ? `<img src="${escapeHTML(image)}" alt="">` : ""}
                    <div>
                        <strong>${escapeHTML(title)}</strong>
                        <p>${escapeHTML(item.description || "")}</p>
                    </div>
                </div>
                <div class="admin-row-actions">
                    <button class="small-btn edit-item" data-index="${index}">ویرایش</button>
                    <button class="small-btn delete delete-item" data-id="${escapeHTML(id)}">حذف</button>
                </div>
            </div>
        `;
    }).join("");

    $$(".edit-item", listElement).forEach(button => {
        button.addEventListener("click", () => {
            const item = list[Number(button.dataset.index)];

            editingItemId = item.id ?? item._id;
            form.elements.title.value = item.title || item.name || "";
            form.elements.price.value = item.price || "";
            form.elements.description.value = item.description || "";
            form.elements.image.value = item.image || item.image_url || "";
            uploadedItemImage = form.elements.image.value;

            if (uploadedItemImage) {
                imagePreview.src = imageUrl(uploadedItemImage);
                imagePreview.classList.remove("hidden");
            } else {
                imagePreview.classList.add("hidden");
            }

            $("#itemSaveButton").textContent = "ذخیره تغییرات";
            message.textContent = "در حال ویرایش: " + (item.title || item.name || "");
            form.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    });

    $$(".delete-item", listElement).forEach(button => {
        button.addEventListener("click", async () => {
            if (!confirm("آیا از حذف این مورد مطمئن هستید؟")) return;

            try {
                await api(`/api/admin/${kind}/${encodeURIComponent(button.dataset.id)}`, {
                    method: "DELETE"
                });

                await loadSiteContent();
                await renderItemManager(kind);
            } catch (error) {
                alert(error.message);
            }
        });
    });
}

/* مدیریت پیام‌های مشتریان */
async function renderMessages() {
    const content = $("#adminContent");
    const result = await api("/api/admin/messages");
    const messages = Array.isArray(result) ? result : (result.messages || []);

    if (!messages.length) {
        content.innerHTML = `<p class="empty-state">پیامی ثبت نشده است.</p>`;
        return;
    }

    content.innerHTML = `
        <h3>پیام‌های دریافتی</h3>
        <div class="admin-list">
            ${messages.map(message => `
                <div class="admin-row">
                    <div>
                        <strong>${escapeHTML(message.name || "بدون نام")}</strong>
                        <p>تلفن: ${escapeHTML(message.phone || "-")}</p>
                        <p>موضوع: ${escapeHTML(message.subject || "-")}</p>
                        <p>${escapeHTML(message.message || "")}</p>
                        <span class="status-badge">${escapeHTML(message.status || "جدید")}</span>
                    </div>
                    <div class="admin-row-actions">
                        <button class="small-btn message-read" data-id="${escapeHTML(message.id)}">علامت‌گذاری به‌عنوان خوانده‌شده</button>
                        <button class="small-btn delete message-delete" data-id="${escapeHTML(message.id)}">حذف</button>
                    </div>
                </div>
            `).join("")}
        </div>
    `;

    $$(".message-read").forEach(button => {
        button.addEventListener("click", async () => {
            try {
                await api(`/api/admin/messages/${encodeURIComponent(button.dataset.id)}`, {
                    method: "PUT",
                    body: JSON.stringify({ status: "خوانده شده" })
                });
                await renderMessages();
            } catch (error) {
                alert(error.message);
            }
        });
    });

    $$(".message-delete").forEach(button => {
        button.addEventListener("click", async () => {
            if (!confirm("پیام حذف شود؟")) return;

            try {
                await api(`/api/admin/messages/${encodeURIComponent(button.dataset.id)}`, {
                    method: "DELETE"
                });
                await renderMessages();
            } catch (error) {
                alert(error.message);
            }
        });
    });
}

/* فرم تنظیمات سایت */
async function renderSettingsForm() {
    const content = $("#adminContent");
    let settings = siteContent.settings || {};

    try {
        const result = await api("/api/admin/settings");
        settings = result.settings || result || settings;
    } catch (error) {
        console.warn("تنظیمات از مسیر مدیریت دریافت نشد:", error);
    }

    uploadedLogo = settings.logo_image || "";
    uploadedHero = settings.hero_image || "";

    content.innerHTML = `
        <h3>تنظیمات عمومی سایت</h3>

        <form id="settingsForm" class="admin-form">
            <label>عنوان سایت
                <input name="site_title" value="${escapeHTML(settings.site_title || "قلخان باز | صنعت، قدرت و مهندسی")}">
            </label>

            <label>حالت نمایش
                <select name="theme_mode">
                    <option value="dark" ${settings.theme_mode !== "light" ? "selected" : ""}>تیره</option>
                    <option value="light" ${settings.theme_mode === "light" ? "selected" : ""}>روشن</option>
                </select>
            </label>

            <label>رنگ اصلی
                <select name="accent">
                    ${[
                        ["#ff851b", "نارنجی"],
                        ["#e5ad51", "طلایی"],
                        ["#2196f3", "آبی"],
                        ["#28a66a", "سبز"],
                        ["#e34d4d", "قرمز"],
                        ["#8b72d9", "بنفش"]
                    ].map(([value, name]) =>
                        `<option value="${value}" ${settings.accent === value ? "selected" : ""}>${name}</option>`
                    ).join("")}
                </select>
            </label>

            <label>رنگ پس‌زمینه
                <select name="background">
                    ${[
                        ["#101317", "ذغالی"],
                        ["#171717", "مشکی"],
                        ["#f3f4f6", "خاکستری روشن"],
                        ["#f5f0e6", "کرم"]
                    ].map(([value, name]) =>
                        `<option value="${value}" ${settings.background === value ? "selected" : ""}>${name}</option>`
                    ).join("")}
                </select>
            </label>

            <label class="wide">عنوان صفحه اصلی
                <input name="hero_title" value="${escapeHTML(settings.hero_title || "")}">
            </label>

            <label class="wide">توضیحات صفحه اصلی
                <textarea name="hero_description" rows="3">${escapeHTML(settings.hero_description || "")}</textarea>
            </label>

            <label>شماره تماس
                <input name="phone" value="${escapeHTML(settings.phone || "")}">
            </label>

            <label>ایمیل
                <input name="email" value="${escapeHTML(settings.email || "")}">
            </label>

            <label class="wide">آدرس
                <input name="address" value="${escapeHTML(settings.address || "")}">
            </label>

            <label>انتخاب لوگو از کامپیوتر
                <input type="file" id="logoFile" accept="image/*">
                <img id="logoPreview" class="preview-image ${uploadedLogo ? "" : "hidden"}"
                    src="${uploadedLogo ? escapeHTML(imageUrl(uploadedLogo)) : ""}" alt="پیش‌نمایش لوگو">
            </label>

            <label>انتخاب تصویر صفحه اصلی
                <input type="file" id="heroFile" accept="image/*">
                <img id="heroPreview" class="preview-image ${uploadedHero ? "" : "hidden"}"
                    src="${uploadedHero ? escapeHTML(imageUrl(uploadedHero)) : ""}" alt="پیش‌نمایش تصویر اصلی">
            </label>

            <input type="hidden" name="logo_image" value="${escapeHTML(uploadedLogo)}">
            <input type="hidden" name="hero_image" value="${escapeHTML(uploadedHero)}">

            <div class="wide">
                <button class="btn btn-primary" type="submit">ذخیره تنظیمات</button>
                <p id="settingsMessage" class="form-message"></p>
            </div>
        </form>
    `;

    const form = $("#settingsForm");
    const message = $("#settingsMessage");

    $("#logoFile").addEventListener("change", async event => {
        const file = event.target.files[0];
        if (!file) return;

        message.textContent = "در حال بارگذاری لوگو...";
        try {
            uploadedLogo = await uploadImage(file);
            form.elements.logo_image.value = uploadedLogo;
            $("#logoPreview").src = imageUrl(uploadedLogo);
            $("#logoPreview").classList.remove("hidden");
            message.textContent = "لوگو بارگذاری شد.";
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
    });

    $("#heroFile").addEventListener("change", async event => {
        const file = event.target.files[0];
        if (!file) return;

        message.textContent = "در حال بارگذاری تصویر صفحه اصلی...";
        try {
            uploadedHero = await uploadImage(file);
            form.elements.hero_image.value = uploadedHero;
            $("#heroPreview").src = imageUrl(uploadedHero);
            $("#heroPreview").classList.remove("hidden");
            message.textContent = "تصویر صفحه اصلی بارگذاری شد.";
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const values = Object.fromEntries(new FormData(form).entries());
        values.logo_image = form.elements.logo_image.value;
        values.hero_image = form.elements.hero_image.value;

        message.textContent = "در حال ذخیره تنظیمات...";
        message.classList.remove("error");

        try {
            await api("/api/admin/settings", {
                method: "PUT",
                body: JSON.stringify(values)
            });

            siteContent.settings = values;
            applySettings(values);
            message.textContent = "تنظیمات با موفقیت ذخیره شد.";
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
    });
}

/* شروع سایت */
async function initializeSite() {
    setupNavigation();
    setupSearch();
    setupContactForm();
    setupAuth();
    setupAdminTabs();

    await loadSiteContent();

    showLoginStatus();
}

document.addEventListener("DOMContentLoaded", initializeSite);
