import type { Poll } from "@/lib/types/polls";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ar from "../../../../messages/ar.json";
import en from "../../../../messages/en.json";
import ku from "../../../../messages/ku.json";
import DeleteAccount from "../../account/dashboard/settings/security/delete-account";
import AccountDeletion from "../../pages/account-deletion";
import PollCard from "./poll-card";

// Render the actual card and disclosure text; keep overlays visible so their
// contents can be checked without a browser or animation timers.
vi.mock("@heroui/react", () => {
  const Box = ({ children }: { children?: ReactNode | ((close: () => void) => ReactNode) }) =>
    createElement("div", null, typeof children === "function" ? children(() => {}) : children);
  return {
    ...Object.fromEntries(
      [
        "Card",
        "CardBody",
        "CardHeader",
        "CardFooter",
        "CheckboxGroup",
        "Dropdown",
        "DropdownTrigger",
        "DropdownMenu",
        "Modal",
        "ModalContent",
        "ModalHeader",
        "ModalBody",
        "ModalFooter",
        "Popover",
        "PopoverTrigger",
        "PopoverContent",
        "Snippet",
        "Button",
        "Spinner",
        "Input",
      ].map((name) => [name, Box]),
    ),
    DropdownItem: ({ children }: { children: ReactNode }) => createElement("div", { role: "menuitem" }, children),
    Avatar: ({ src, title }: { src?: string; title?: string }) => createElement("span", { "data-avatar": src, title }),
    useDisclosure: () => ({ isOpen: true, onOpen() {}, onClose() {}, onOpenChange() {} }),
  };
});
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "unauthenticated", data: { user: { has_password: true } } }),
}));
vi.mock("@/lib/fonts/fonts", () => ({ ibm: { className: "font-test" } }));
vi.mock("@/lib/recaptcha", () => ({ generateToken: vi.fn() }));
vi.mock("@/i18n/routing", () => ({
  useRouter: () => ({}),
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));
vi.mock("@/components/shared/verification-badge", () => ({
  VerificationBadge: ({ kind }: { kind?: string | null }) =>
    kind ? createElement("span", { "data-badge": kind }) : null,
}));
vi.mock("./poll-option-row", () => ({
  default: ({ option }: { option: string }) => createElement("div", null, option),
}));
vi.mock("./voters-modal", () => ({ default: () => null }));

const messages = { ar, en, ku };
function render(locale: keyof typeof messages, content: ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {content}
    </NextIntlClientProvider>,
  );
}

const poll: Poll = {
  id: "42",
  question: "Retained poll question?",
  created_at: "2026-01-01",
  start_date: "2026-01-01",
  end_date: "2099-01-01",
  options: [{ id: "1", option_text: "Yes", votes_count: 3, percentage: 100 }],
  user: {
    uuid: "author",
    name: "Test",
    surname: "Member",
    avatar: "https://example.test/avatar.jpg",
    verification_badge: "both",
  },
  audience_only: false,
  is_in_audience: true,
  audience_failures: [],
  max_selections: 1,
  audience_can_add_options: false,
  deletion_reason: null,
  votes_count: 3,
  ups_count: 0,
  downs_count: 0,
  reveal_results: "before-voting",
  voters_are_visible: true,
};

describe("retained poll authors", () => {
  it.each(["ar", "en", "ku"] as const)("renders deleted and legacy null authors safely in %s", (locale) => {
    for (const user of [
      null,
      { uuid: null, name: messages[locale].polls.deletedUser, is_deleted: true },
      { ...poll.user!, is_deleted: true },
    ]) {
      const html = render(locale, <PollCard poll={{ ...poll, user }} />);
      expect(html).toContain(messages[locale].polls.deletedUser);
      expect(html).toContain(poll.question);
      expect(html).toContain("Yes");
      expect(html).toContain(messages[locale].polls.actions.timeline);
      expect(html).toContain(messages[locale].polls.actions.share);
      expect(html).not.toContain(messages[locale].polls.actions.author);
      expect(html).not.toContain("Test Member");
      expect(html).not.toContain("avatar.jpg");
      expect(html).not.toContain("data-badge");
    }
  });

  it("keeps the author menu, avatar and badge for an existing account", () => {
    const html = render("en", <PollCard poll={poll} />);
    expect(html).toContain("Test Member");
    expect(html).toContain(en.polls.actions.author);
    expect(html).toContain("avatar.jpg");
    expect(html).toContain('data-badge="both"');
  });
});

describe("deletion disclosures", () => {
  it.each(["ar", "en", "ku"] as const)("shows the removed and retained records in %s", (locale) => {
    const copy = messages[locale].account.dashboard.security.deleteAccount;
    const settings = render(locale, <DeleteAccount />);
    expect(settings).toContain(copy.warningBody);
    expect(settings).toContain(copy.retentionBody);
    expect(settings).toContain(copy.acknowledgement);
    const publicPage = render(locale, <AccountDeletion />);
    expect(publicPage).toContain(messages[locale].accountDeletionPublic.data.deleted);
    expect(publicPage).toContain(messages[locale].accountDeletionPublic.data.retained);
  });
});
