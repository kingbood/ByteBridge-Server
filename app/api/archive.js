// The state transition and order check must use the same SQL statement.
export async function archiveLot(action, key, admin, run, fail) {
  if (!admin) return fail("Нет доступа",403);
  const deleting=action.type==="trash";
  const previous=action.expected;
  const states=["published","hidden","ready","draft"];
  if (!states.includes(previous)) return fail("Уточните статус объявления");
  const source=deleting?previous:"trash:"+previous;
  // Restoring a deleted listing must never silently resume sales.
  const target=deleting?"trash:"+previous:previous==="published"?"hidden":previous;
  const result=await run(`UPDATE lots SET state=? WHERE id=? AND state=?
    AND NOT EXISTS (SELECT 1 FROM orders WHERE lot=lots.id)`,target,key,source);
  if (!result.meta.changes) return fail("Статус изменился или товар связан с заказом. Обновите список.",409);
  return null;
}
