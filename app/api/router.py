from fastapi import APIRouter

from app.api.routes import admin, admin_health, admin_logs, analytics, auth, chat, expenses, health, media, notifications, orders, products, promos, public, push, reports, returns, reviews, stores

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(analytics.router)
api_router.include_router(auth.router)
api_router.include_router(stores.router)
api_router.include_router(products.router)
api_router.include_router(media.router)
api_router.include_router(orders.router)
api_router.include_router(expenses.router)
api_router.include_router(returns.router)
api_router.include_router(promos.router)
api_router.include_router(reviews.router)
api_router.include_router(reports.router)
api_router.include_router(admin.router)
api_router.include_router(admin_logs.router)
api_router.include_router(admin_health.router)
api_router.include_router(public.router)
api_router.include_router(chat.router)
api_router.include_router(notifications.router)
api_router.include_router(push.router)
