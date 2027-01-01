import uuid
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_permission
from app.db import get_db
from app.models import StoreExpense
from app.schemas import BulkDeleteRequest, ExpenseCreateRequest, ExpenseUpdateRequest
from app.services.promos import today_date
from app.services.serializers import expense_dict

router = APIRouter(prefix="/expenses", tags=["expenses"])


def _money(value: Decimal | int | float | None) -> Decimal:
    return Decimal(value or 0).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _expense_filters(user, start_date: date | None, end_date: date | None, search: str | None):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="Tanggal selesai harus sama dengan atau setelah tanggal mulai",
        )
    filters = [StoreExpense.store_id == user.store_id]
    if start_date:
        filters.append(StoreExpense.expense_date >= start_date)
    if end_date:
        filters.append(StoreExpense.expense_date <= end_date)
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(or_(StoreExpense.description.ilike(like)))
    return filters


@router.get("")
async def list_expenses(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = _expense_filters(user, start_date, end_date, search)
    total = await db.scalar(select(func.count(StoreExpense.id)).where(*filters)) or 0
    total_amount = await db.scalar(
        select(func.coalesce(func.sum(StoreExpense.total), 0)).where(*filters)
    ) or 0
    rows = (
        await db.scalars(
            select(StoreExpense)
            .where(*filters)
            .order_by(StoreExpense.expense_date.desc(), StoreExpense.created_at.desc(), StoreExpense.id)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "expenses": [expense_dict(e) for e in rows],
        "summary": {
            "count": int(total),
            "total_amount": round(float(total_amount), 2),
        },
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_expense(
    payload: ExpenseCreateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    quantity = _money(payload.quantity)
    unit_price = _money(payload.unit_price)
    expense = StoreExpense(
        store_id=user.store_id,
        expense_date=payload.expense_date or today_date(),
        description=payload.description.strip(),
        quantity=quantity,
        unit_price=unit_price,
        total=_money(quantity * unit_price),
        created_by=user.id,
    )
    db.add(expense)
    await db.commit()
    await db.refresh(expense)
    return {"message": "Pengeluaran berhasil dicatat", "expense": expense_dict(expense)}


@router.post("/bulk-delete")
async def bulk_delete_expenses(
    payload: BulkDeleteRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(StoreExpense).where(
                StoreExpense.store_id == user.store_id,
                StoreExpense.id.in_(payload.ids),
            )
        )
    ).all()
    if not rows:
        raise HTTPException(status_code=404, detail="Pengeluaran tidak ditemukan")
    ids = [row.id for row in rows]
    for row in rows:
        await db.delete(row)
    await db.commit()
    return {
        "message": f"{len(ids)} pengeluaran dihapus",
        "deleted": len(ids),
        "ids": [str(i) for i in ids],
    }


async def _get_expense(db: AsyncSession, store_id: uuid.UUID, expense_id: uuid.UUID) -> StoreExpense:
    expense = await db.scalar(
        select(StoreExpense).where(
            StoreExpense.id == expense_id, StoreExpense.store_id == store_id
        )
    )
    if not expense:
        raise HTTPException(status_code=404, detail="Pengeluaran tidak ditemukan")
    return expense


@router.put("/{expense_id}")
async def update_expense(
    expense_id: uuid.UUID,
    payload: ExpenseUpdateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    expense = await _get_expense(db, user.store_id, expense_id)
    data = payload.model_dump(exclude_unset=True)
    if "expense_date" in data and data["expense_date"] is not None:
        expense.expense_date = data["expense_date"]
    if "description" in data and data["description"] is not None:
        expense.description = data["description"].strip()
    if "quantity" in data and data["quantity"] is not None:
        expense.quantity = _money(data["quantity"])
    if "unit_price" in data and data["unit_price"] is not None:
        expense.unit_price = _money(data["unit_price"])
    expense.total = _money(Decimal(expense.quantity or 0) * Decimal(expense.unit_price or 0))
    await db.commit()
    await db.refresh(expense)
    return {"message": "Pengeluaran berhasil diperbarui", "expense": expense_dict(expense)}


@router.delete("/{expense_id}")
async def delete_expense(
    expense_id: uuid.UUID,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    expense = await _get_expense(db, user.store_id, expense_id)
    await db.delete(expense)
    await db.commit()
    return {"message": "Pengeluaran berhasil dihapus", "id": str(expense_id)}
