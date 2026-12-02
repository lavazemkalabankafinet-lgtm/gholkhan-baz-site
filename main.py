
import os
import sqlite3
import secrets
import hashlib
import hmac
from pathlib import Path
from datetime import datetime
from typing import Optional, Any

from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    UploadFile,
    File,
    Header
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel


# =========================================================
# مسیرها و تنظیمات اصلی
# =========================================================

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "database.db"
UPLOAD_DIR = BASE_DIR / "uploads"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Gholkhan@2026")

ALLOWED_KINDS = ("products", "services", "projects")

DEFAULT_SETTINGS = {
    "site_title": "قلخان باز | صنعت، قدرت و مهندسی",
    "theme_mode": "dark",
    "accent": "#ff851b",
    "background": "#101317",
    "hero_title": "قدرت در ساخت، هنر در مهندسی",
    "hero_description": "ارائه خدمات تخصصی جوشکاری، برشکاری، ساخت سازه‌های فلزی و اجرای پروژه‌های صنعتی",
    "phone": "",
    "address": "",
    "email": "",
    "logo_image": "",
    "hero_image": ""
}


# =========================================================
# ساخت برنامه FastAPI
# =========================================================

app = FastAPI(
    title="Gholkhan Baz API",
    description="بک‌اند وب‌سایت مجموعه صنعتی قلخان باز",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads"
)


# =========================================================
# اتصال به پایگاه داده
# =========================================================

def get_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    try:
        yield connection
    finally:
        connection.close()


def initialize_database():
    connection = sqlite3.connect(DB_PATH)
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'customer',
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token TEXT UNIQUE NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            image TEXT DEFAULT '',
            price TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            subject TEXT DEFAULT '',
            message TEXT NOT NULL,
            status TEXT DEFAULT 'جدید',
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT DEFAULT ''
        )
    """)

    # ثبت تنظیمات اولیه
    for key, value in DEFAULT_SETTINGS.items():
        cursor.execute("""
            INSERT OR IGNORE INTO settings (key, value)
            VALUES (?, ?)
        """, (key, str(value)))

    # ایجاد مدیر اولیه، فقط اگر قبلاً وجود نداشته باشد
    cursor.execute(
        "SELECT id FROM users WHERE username = ?",
        (ADMIN_USERNAME,)
    )

    if cursor.fetchone() is None:
        password_hash = hash_password(ADMIN_PASSWORD)

        cursor.execute("""
            INSERT INTO users
            (username, name, password_hash, role, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (
            ADMIN_USERNAME,
            "مدیر سایت",
            password_hash,
            "admin",
            datetime.now().isoformat()
        ))

    connection.commit()
    connection.close()


# =========================================================
# رمز عبور و احراز هویت
# =========================================================

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)

    hashed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        200000
    ).hex()

    return salt + "$" + hashed


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, original_hash = stored_hash.split("$", 1)

        new_hash = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            200000
        ).hex()

        return hmac.compare_digest(new_hash, original_hash)

    except Exception:
        return False


def create_token() -> str:
    return secrets.token_urlsafe(48)


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: sqlite3.Connection = Depends(get_db)
):
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="ابتدا وارد حساب کاربری شوید."
        )

    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="توکن ورود معتبر نیست."
        )

    token = authorization.replace("Bearer ", "", 1).strip()

    user = db.execute("""
        SELECT users.id, users.username, users.name, users.role
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token = ?
    """, (token,)).fetchone()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="نشست کاربری معتبر نیست. دوباره وارد شوید."
        )

    return dict(user)


def require_admin(
    user: dict = Depends(get_current_user)
):
    if user.get("role") != "admin":
        raise HTTPException(
            status_code=403,
            detail="شما اجازه دسترسی به بخش مدیریت را ندارید."
        )

    return user


# =========================================================
# مدل‌های ورودی
# =========================================================

class RegisterInput(BaseModel):
    username: str
    password: str
    name: str


class LoginInput(BaseModel):
    username: str
    password: str


class MessageInput(BaseModel):
    name: str
    phone: str
    subject: str = ""
    message: str


class ItemInput(BaseModel):
    title: str
    description: str = ""
    image: str = ""
    price: str = ""


class SettingsInput(BaseModel):
    values: dict[str, Any]


# =========================================================
# ابزارهای کمکی
# =========================================================

def item_to_dict(row):
    return {
        "id": row["id"],
        "kind": row["kind"],
        "title": row["title"],
        "name": row["title"],
        "description": row["description"],
        "image": row["image"],
        "price": row["price"],
        "created_at": row["created_at"]
    }


def message_to_dict(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "phone": row["phone"],
        "subject": row["subject"],
        "message": row["message"],
        "status": row["status"],
        "created_at": row["created_at"]
    }


def get_settings_dict(db):
    rows = db.execute(
        "SELECT key, value FROM settings"
    ).fetchall()

    return {
        row["key"]: row["value"]
        for row in rows
    }


def save_settings(db, values):
    allowed_keys = set(DEFAULT_SETTINGS.keys())

    for key, value in values.items():
        if key not in allowed_keys:
            continue

        db.execute("""
            INSERT INTO settings (key, value)
            VALUES (?, ?)
            ON CONFLICT(key)
            DO UPDATE SET value = excluded.value
        """, (key, str(value)))

    db.commit()


# =========================================================
# صفحه اصلی و دریافت محتوای سایت
# =========================================================

@app.get("/")
def home():
    return {
        "message": "بک‌اند سایت قلخان باز فعال است.",
        "status": "online"
    }


@app.get("/api/content")
def get_site_content(db: sqlite3.Connection = Depends(get_db)):
    result = {}

    for kind in ALLOWED_KINDS:
        rows = db.execute("""
            SELECT * FROM items
            WHERE kind = ?
            ORDER BY id DESC
        """, (kind,)).fetchall()

        result[kind] = [item_to_dict(row) for row in rows]

    result["settings"] = get_settings_dict(db)

    return result


# =========================================================
# ثبت‌نام و ورود
# =========================================================

@app.post("/api/auth/register")
def register(
    data: RegisterInput,
    db: sqlite3.Connection = Depends(get_db)
):
    username = data.username.strip()
    name = data.name.strip()
    password = data.password

    if len(username) < 3:
        raise HTTPException(
            status_code=400,
            detail="نام کاربری باید حداقل ۳ حرف باشد."
        )

    if len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="رمز عبور باید حداقل ۶ کاراکتر باشد."
        )

    if not name:
        raise HTTPException(
            status_code=400,
            detail="نام و نام خانوادگی را وارد کنید."
        )

    existing = db.execute(
        "SELECT id FROM users WHERE username = ?",
        (username,)
    ).fetchone()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="این نام کاربری قبلاً ثبت شده است."
        )

    password_hash = hash_password(password)

    cursor = db.execute("""
        INSERT INTO users
        (username, name, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?)
    """, (
        username,
        name,
        password_hash,
        "customer",
        datetime.now().isoformat()
    ))

    db.commit()

    user_id = cursor.lastrowid
    token = create_token()

    db.execute("""
        INSERT INTO sessions (user_id, token, created_at)
        VALUES (?, ?, ?)
    """, (
        user_id,
        token,
        datetime.now().isoformat()
    ))

    db.commit()

    user = {
        "id": user_id,
        "username": username,
        "name": name,
        "role": "customer"
    }

    return {
        "token": token,
        "access_token": token,
        "user": user,
        "role": "customer",
        "name": name
    }


@app.post("/api/auth/login")
def login(
    data: LoginInput,
    db: sqlite3.Connection = Depends(get_db)
):
    username = data.username.strip()

    user = db.execute("""
        SELECT * FROM users
        WHERE username = ?
    """, (username,)).fetchone()

    if user is None or not verify_password(
        data.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="نام کاربری یا رمز عبور اشتباه است."
        )

    token = create_token()

    db.execute("""
        INSERT INTO sessions (user_id, token, created_at)
        VALUES (?, ?, ?)
    """, (
        user["id"],
        token,
        datetime.now().isoformat()
    ))

    db.commit()

    user_data = {
        "id": user["id"],
        "username": user["username"],
        "name": user["name"],
        "role": user["role"]
    }

    return {
        "token": token,
        "access_token": token,
        "user": user_data,
        "role": user["role"],
        "name": user["name"]
    }


@app.get("/api/auth/me")
def auth_me(user: dict = Depends(get_current_user)):
    return {"user": user}


@app.post("/api/auth/logout")
def logout(
    authorization: Optional[str] = Header(default=None),
    db: sqlite3.Connection = Depends(get_db)
):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.replace("Bearer ", "", 1).strip()

        db.execute(
            "DELETE FROM sessions WHERE token = ?",
            (token,)
        )
        db.commit()

    return {"message": "از حساب خارج شدید."}


# =========================================================
# ارسال پیام از فرم تماس
# =========================================================

@app.post("/api/messages")
def create_message(
    data: MessageInput,
    db: sqlite3.Connection = Depends(get_db)
):
    if not data.name.strip() or not data.phone.strip() or not data.message.strip():
        raise HTTPException(
            status_code=400,
            detail="لطفاً همه فیلدهای ضروری را تکمیل کنید."
        )

    cursor = db.execute("""
        INSERT INTO messages
        (name, phone, subject, message, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        data.name.strip(),
        data.phone.strip(),
        data.subject.strip(),
        data.message.strip(),
        "جدید",
        datetime.now().isoformat()
    ))

    db.commit()

    return {
        "message": "پیام شما با موفقیت ثبت شد.",
        "id": cursor.lastrowid
    }


# =========================================================
# مدیریت پیام‌ها
# این مسیرها باید قبل از مسیرهای عمومی مدیریت تعریف شوند.
# =========================================================

@app.get("/api/admin/messages")
def admin_get_messages(
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    rows = db.execute("""
        SELECT * FROM messages
        ORDER BY id DESC
    """).fetchall()

    return {
        "messages": [message_to_dict(row) for row in rows]
    }


@app.put("/api/admin/messages/{message_id}")
def admin_update_message(
    message_id: int,
    data: dict,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    message = db.execute(
        "SELECT id FROM messages WHERE id = ?",
        (message_id,)
    ).fetchone()

    if message is None:
        raise HTTPException(
            status_code=404,
            detail="پیام پیدا نشد."
        )

    status = str(data.get("status", "خوانده شده"))

    db.execute("""
        UPDATE messages
        SET status = ?
        WHERE id = ?
    """, (status, message_id))

    db.commit()

    return {"message": "وضعیت پیام تغییر کرد."}


@app.delete("/api/admin/messages/{message_id}")
def admin_delete_message(
    message_id: int,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    message = db.execute(
        "SELECT id FROM messages WHERE id = ?",
        (message_id,)
    ).fetchone()

    if message is None:
        raise HTTPException(
            status_code=404,
            detail="پیام پیدا نشد."
        )

    db.execute(
        "DELETE FROM messages WHERE id = ?",
        (message_id,)
    )

    db.commit()

    return {"message": "پیام حذف شد."}


# =========================================================
# آمار پنل مدیریت
# =========================================================

@app.get("/api/admin/stats")
def admin_stats(
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    products = db.execute(
        "SELECT COUNT(*) FROM items WHERE kind = 'products'"
    ).fetchone()[0]

    services = db.execute(
        "SELECT COUNT(*) FROM items WHERE kind = 'services'"
    ).fetchone()[0]

    projects = db.execute(
        "SELECT COUNT(*) FROM items WHERE kind = 'projects'"
    ).fetchone()[0]

    messages = db.execute(
        "SELECT COUNT(*) FROM messages"
    ).fetchone()[0]

    unread = db.execute("""
        SELECT COUNT(*) FROM messages
        WHERE status = 'جدید'
    """).fetchone()[0]

    return {
        "products": products,
        "services": services,
        "projects": projects,
        "messages": messages,
        "unread_messages": unread
    }


# =========================================================
# دریافت تنظیمات مدیریت
# =========================================================

@app.get("/api/admin/settings")
def admin_get_settings(
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    return {
        "settings": get_settings_dict(db)
    }


@app.put("/api/admin/settings")
def admin_update_settings(
    data: dict,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    save_settings(db, data)

    return {
        "message": "تنظیمات ذخیره شد.",
        "settings": get_settings_dict(db)
    }


# =========================================================
# بارگذاری تصویر
# =========================================================

@app.post("/api/admin/upload")
async def admin_upload_image(
    file: UploadFile = File(...),
    user: dict = Depends(require_admin)
):
    allowed_types = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif"
    }

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="فرمت تصویر مجاز نیست. JPG، PNG، WEBP یا GIF انتخاب کنید."
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="فایل انتخاب‌شده خالی است."
        )

    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="حجم تصویر نباید بیشتر از ۵ مگابایت باشد."
        )

    extension = allowed_types[file.content_type]
    filename = secrets.token_hex(16) + extension
    destination = UPLOAD_DIR / filename

    with open(destination, "wb") as image_file:
        image_file.write(content)

    await file.close()

    return {
        "message": "تصویر با موفقیت بارگذاری شد.",
        "url": "/uploads/" + filename,
        "filename": filename
    }


# =========================================================
# دریافت محصولات، خدمات و پروژه‌ها
# =========================================================

@app.get("/api/admin/{kind}")
def admin_get_items(
    kind: str,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    if kind not in ALLOWED_KINDS:
        raise HTTPException(
            status_code=404,
            detail="بخش موردنظر پیدا نشد."
        )

    rows = db.execute("""
        SELECT * FROM items
        WHERE kind = ?
        ORDER BY id DESC
    """, (kind,)).fetchall()

    return [item_to_dict(row) for row in rows]


# =========================================================
# افزودن محصول، خدمت یا پروژه
# =========================================================

@app.post("/api/admin/{kind}")
def admin_create_item(
    kind: str,
    data: ItemInput,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    if kind not in ALLOWED_KINDS:
        raise HTTPException(
            status_code=404,
            detail="نوع اطلاعات معتبر نیست."
        )

    title = data.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="عنوان را وارد کنید."
        )

    cursor = db.execute("""
        INSERT INTO items
        (kind, title, description, image, price, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        kind,
        title,
        data.description,
        data.image,
        data.price,
        datetime.now().isoformat()
    ))

    db.commit()

    return {
        "message": "اطلاعات با موفقیت اضافه شد.",
        "id": cursor.lastrowid
    }


# =========================================================
# ویرایش محصول، خدمت یا پروژه
# =========================================================

@app.put("/api/admin/{kind}/{item_id}")
def admin_update_item(
    kind: str,
    item_id: int,
    data: ItemInput,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    if kind not in ALLOWED_KINDS:
        raise HTTPException(
            status_code=404,
            detail="نوع اطلاعات معتبر نیست."
        )

    item = db.execute("""
        SELECT id FROM items
        WHERE id = ? AND kind = ?
    """, (item_id, kind)).fetchone()

    if item is None:
        raise HTTPException(
            status_code=404,
            detail="مورد موردنظر پیدا نشد."
        )

    db.execute("""
        UPDATE items
        SET title = ?,
            description = ?,
            image = ?,
            price = ?
        WHERE id = ? AND kind = ?
    """, (
        data.title.strip(),
        data.description,
        data.image,
        data.price,
        item_id,
        kind
    ))

    db.commit()

    return {"message": "اطلاعات با موفقیت ویرایش شد."}


# =========================================================
# حذف محصول، خدمت یا پروژه
# =========================================================

@app.delete("/api/admin/{kind}/{item_id}")
def admin_delete_item(
    kind: str,
    item_id: int,
    user: dict = Depends(require_admin),
    db: sqlite3.Connection = Depends(get_db)
):
    if kind not in ALLOWED_KINDS:
        raise HTTPException(
            status_code=404,
            detail="نوع اطلاعات معتبر نیست."
        )

    item = db.execute("""
        SELECT id FROM items
        WHERE id = ? AND kind = ?
    """, (item_id, kind)).fetchone()

    if item is None:
        raise HTTPException(
            status_code=404,
            detail="مورد موردنظر پیدا نشد."
        )

    db.execute("""
        DELETE FROM items
        WHERE id = ? AND kind = ?
    """, (item_id, kind))

    db.commit()

    return {"message": "مورد با موفقیت حذف شد."}


# =========================================================
# راه‌اندازی پایگاه داده هنگام شروع برنامه
# =========================================================

@app.on_event("startup")
def startup_event():
    initialize_database()


# =========================================================
# اجرای مستقیم فایل
# =========================================================

if __name__ == "__main__":
    import uvicorn

    initialize_database()

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8000,
        reload=False
    )
