export const FLASH: Record<string, [string, boolean]> = {
  status_changed: ["Статус заказа изменён.", true], e_transition: ["Такой переход статуса недоступен.", false],
  saved: ["Изменения сохранены.", true], created: ["Создано и сохранено в базе.", true], deleted: ["Удалено.", true],
  published: ["Опубликовано: теперь это видно посетителям.", true], hidden: ["Скрыто от посетителей.", true],
  reordered: ["Порядок изменён.", true], deleted_moved: ["Категория удалена, блюда перемещены.", true],
  e_notfound: ["Запись не найдена: возможно, она уже удалена.", false], e_exists: ["Запись с таким названием уже существует в этом месте.", false],
  e_invalid: ["Проверьте данные и попробуйте снова.", false], e_error: ["Не удалось выполнить действие. Попробуйте позже.", false],
  e_move_target: ["В категории есть блюда: выберите, куда их переместить.", false],
  e_conflict: ["Не удалось переместить: в целевой категории уже есть блюдо или подкатегория с таким названием.", false],
  e_nothing: ["Ничего не выбрано.", false],
};

export function flashMessage(m?: string, n?: string, s?: string): [string, boolean] | null {
  if (m === "bulk") return [`Изменено позиций: ${Number(n) || 0}.${Number(s) ? ` Пропущено: ${Number(s)} (нет цены или категории, не снята отметка проверки либо уже в этом состоянии).` : ""}`, Number(n) > 0];
  return m ? FLASH[m] ?? null : null;
}
