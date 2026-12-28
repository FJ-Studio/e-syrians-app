import { PromiseIcon, control } from "./presentation";

/** Same search field on the calendar, list, and directory. Enter or the icon submits. */
export function PromiseSearch({
  action,
  label,
  value,
  hidden = [],
}: {
  action: string;
  label: string;
  value: string;
  hidden?: [string, string][];
}) {
  return (
    <form
      role="search"
      action={action}
      className="relative flex min-w-0 flex-[1_1_15rem] items-center sm:max-w-[22.5rem]"
    >
      {hidden.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="min-w-0 flex-1">
        <span className="sr-only">{label}</span>
        <input
          key={value}
          name="q"
          type="search"
          maxLength={120}
          defaultValue={value}
          placeholder={label}
          className={`${control} ps-10`}
        />
      </label>
      <button
        type="submit"
        aria-label={label}
        className="text-default-600 hover:text-primary focus-visible:outline-primary rounded-small absolute inset-s-1 grid size-8 place-items-center focus-visible:outline-2"
      >
        <PromiseIcon name="search" />
      </button>
    </form>
  );
}
