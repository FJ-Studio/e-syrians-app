import { GOOGLE_PLAY_URL } from "@/lib/constants/misc";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import ku from "../../../messages/ku.json";

const session = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ status: session.status, data: null }) }));
vi.mock("../shared/themed-logo", () => ({ default: () => <span>Brand mark</span> }));

import Home from "../../app/[locale]/page";
import Faq from "../pages/faq/faq";
import ClosingInvitation from "./closing-invitation";
import HomepageSections from "./sections";

const messages = { en, ar, ku };
type Locale = keyof typeof messages;
const diasporaPoll = {
  en: {
    audience: "Audience: members living abroad",
    question: "What kind of activities would you like the Syrian community to organise in your country of residence?",
    options: ["Social gatherings", "Cultural and language activities", "Professional meetups and networking"],
  },
  ar: {
    audience: "الجمهور: الأعضاء المقيمون في الخارج",
    question: "ما نوع الأنشطة التي تودّ أن ينظّمها المجتمع السوري في بلد إقامتك؟",
    options: ["لقاءات اجتماعية", "أنشطة ثقافية ولغوية", "لقاءات مهنية وتبادل خبرات"],
  },
  ku: {
    audience: "Kom: endamên li derveyî welêt dijîn",
    question: "Tu dixwazî civaka Sûriyan li welatê ku tu lê dijî çi cure çalakiyan organîze bike?",
    options: ["Hevdîtinên civakî", "Çalakiyên çandî û zimanî", "Hevdîtinên pîşeyî û parvekirina ezmûnan"],
  },
};
const text = (value: string) =>
  value
    .replace(/<[^>]*>/g, "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
const hrefs = (markup: string) => [...markup.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);

function render(locale: Locale, children: ReactNode = <HomepageSections />) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {children}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  session.status = "unauthenticated";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(["en", "ar", "ku"] as const)("homepage content in %s", (locale) => {
  const copy = messages[locale].homepage;

  it("renders five labelled sections in the supplied order with a working features anchor", () => {
    const markup = render(locale);
    expect([...markup.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1])).toEqual([
      "about",
      "ways",
      "trust",
      "apps",
      "join",
    ]);
    for (const id of ["about", "ways", "trust", "apps", "join"]) {
      expect(markup).toContain(`aria-labelledby="home-${id}-title"`);
      expect(markup).toContain(`<h2 id="home-${id}-title"`);
    }
    expect(hrefs(markup)).toContain("#ways");
    expect(markup).not.toContain('id="waysb"');
    expect(hrefs(markup)).not.toContain("#");
    expect(markup).not.toMatch(/<h1\b/);
  });

  it("keeps the real hero and its original copy while removing only the homepage FAQ", () => {
    const markup = render(locale, <Home />);
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
    expect(text(markup)).toContain(messages[locale].hero.title);
    expect(text(markup)).toContain(messages[locale].hero.description);
    for (const image of ["mix", "aleppo", "hama", "palmyra", "damascus"]) {
      expect(markup).toContain(`${image}.jpg`);
    }
    expect(text(markup)).not.toContain(messages[locale].faq.title);
    expect(hrefs(markup)).toContain(`/${locale}/faq`);
    expect(markup).not.toContain("homepage-design/assets");
  });

  it("preserves locale-aware destinations without linking to unreleased features or an unavailable iOS app", () => {
    const markup = render(locale);
    expect(hrefs(markup)).toEqual([
      "#ways",
      `/${locale}/census`,
      `/${locale}/polls`,
      `/${locale}/feature-requests`,
      `/${locale}/faq`,
      GOOGLE_PLAY_URL,
      `/${locale}/auth/sign-in`,
      `/${locale}/polls`,
    ]);
    expect(markup).toContain(`href="${GOOGLE_PLAY_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(markup).not.toMatch(/\/promises|Promise Tracker|الراصد|apps\.apple\.com|appstoreconnect|TestFlight/);
  });

  it("shows a localized iOS coming-soon note beside Google Play without a pretend download link", () => {
    const apps = render(locale).match(/<section id="apps"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
    const expected = {
      en: "Coming soon on iOS.",
      ar: "قريبًا على iOS.",
      ku: "iOS — di nêzîk de.",
    }[locale];
    expect(text(apps)).toContain(expected);
    expect(apps).toMatch(/<p[^>]*>[^<]*(?:<bdi dir="ltr">iOS<\/bdi>)[^<]*<\/p>/);
    expect(hrefs(apps)).toEqual([GOOGLE_PLAY_URL]);
    expect(apps).not.toMatch(/Apple|TestFlight|apps\.apple\.com|appstoreconnect/);
  });

  it("labels all three fictional examples and renders no live forms or pretend interactive controls", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const markup = render(locale);
    const examples = [...markup.matchAll(/<figure\b[^>]*>[\s\S]*?<\/figure>/g)].map((match) => match[0]);
    expect(examples).toHaveLength(3);
    for (const label of [copy.examples.data_label, copy.examples.poll_label, copy.examples.idea_label]) {
      expect(text(markup)).toContain(label);
    }
    for (const figure of examples) {
      expect(figure).toMatch(/<figcaption\b/);
      expect(figure).not.toMatch(/<(button|input|form|a)\b|tabindex=/i);
    }
    expect(markup).not.toMatch(/<form\b|<input\b/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the owner's chosen fictional names and matching initials", () => {
    const markup = render(locale);
    const expected = locale === "ar" ? ["شادي ك.", "فراس د.", "ش", "ف"] : ["Shadi K.", "Feras D.", "SK", "FD"];
    expect([
      copy.examples.poll_author,
      copy.examples.idea_author,
      copy.examples.poll_initials,
      copy.examples.idea_initials,
    ]).toEqual(expected);
    expect(text(markup)).toContain(expected[0]);
    expect(text(markup)).toContain(expected[1]);
  });

  it("pairs the abroad audience with a localised diaspora question and its three relevant options", () => {
    const expected = diasporaPoll[locale];
    expect({
      audience: copy.examples.audience,
      question: copy.examples.question,
      options: [copy.examples.option_1, copy.examples.option_2, copy.examples.option_3],
    }).toEqual(expected);

    const poll = render(locale).match(/<figure\b[^>]*data-home-example="poll"[^>]*>[\s\S]*?<\/figure>/)?.[0] ?? "";
    expect(poll).not.toBe("");
    for (const value of [copy.examples.poll_label, copy.examples.poll_author, expected.audience, expected.question]) {
      expect(text(poll)).toContain(value);
    }
    const options = [...poll.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => text(match[1]));
    expect(options).toEqual(expected.options);
    expect(poll).not.toMatch(/<(button|input|form|a)\b|tabindex=/i);
  });

  it("explains audiences and both verification types, including the optional paid check", () => {
    const markup = render(locale);
    const content = text(markup);
    for (const value of [
      copy.ways.polls.audience_title,
      copy.ways.polls.audience_description,
      copy.ways.polls.caption,
      copy.trust.community.title,
      copy.trust.community.description,
      copy.trust.identity.title,
      copy.trust.identity.description,
      copy.trust.identity.help,
      copy.trust.note,
    ]) {
      expect(content).toContain(text(value));
    }
    expect(markup).toContain('aria-labelledby="home-community-title"');
    expect(markup).toContain('aria-labelledby="home-identity-title"');
    expect(markup).toMatch(/<bdi dir="ltr">Didit<\/bdi>/);
    expect(markup).toMatch(/<bdi dir="ltr">E-Syrians<\/bdi>/);
    expect(markup).toMatch(/<bdi dir="ltr">18–29<\/bdi>/);
  });

  it("shows a sign-in invitation only for guests", () => {
    const markup = render(locale, <ClosingInvitation />);
    expect(hrefs(markup)).toEqual([`/${locale}/auth/sign-in`, `/${locale}/polls`]);
    expect(text(markup)).toContain(copy.join.guest_action);
    expect(text(markup)).toContain(copy.join.guest_description);
    expect(text(markup)).not.toContain(copy.join.member_action);
  });

  it("gives signed-in members their account destination and no create-account instruction", () => {
    session.status = "authenticated";
    const markup = render(locale, <ClosingInvitation />);
    expect(hrefs(markup)).toEqual([`/${locale}/account`, `/${locale}/polls`]);
    expect(text(markup)).toContain(copy.join.member_action);
    expect(text(markup)).toContain(copy.join.member_description);
    expect(text(markup)).not.toContain(copy.join.guest_description);
    expect(text(markup)).not.toContain(copy.join.guest_action);
  });

  it("keeps the primary action disabled while session state is loading without flashing sign-in", () => {
    session.status = "loading";
    const markup = render(locale, <ClosingInvitation />);
    expect(hrefs(markup)).toEqual([`/${locale}/polls`]);
    expect(markup).toMatch(/<button[^>]*disabled/);
    expect(markup).toContain('aria-busy="true"');
    expect(text(markup)).toContain(copy.join.loading_action);
    expect(text(markup)).not.toContain(copy.join.guest_description);
    expect(text(markup)).not.toContain(copy.join.guest_action);
  });

  it("retains the full standalone FAQ content", () => {
    const markup = render(locale, <Faq />);
    expect(text(markup)).toContain(messages[locale].faq.title);
    let questions = 0;
    for (const category of ["general", "account", "security", "polls", "donations"] as const) {
      for (const [key, value] of Object.entries(messages[locale].faq[category])) {
        if (/^q\d+$/.test(key) && typeof value === "object") {
          expect(text(markup)).toContain(value.title);
          questions += 1;
        }
      }
    }
    expect(questions).toBe(27);
    expect(markup).not.toContain("data-homepage-sections");
  });
});

it("keeps homepage translation keys synchronized without using an English fallback", () => {
  function keys(value: object, prefix = ""): string[] {
    return Object.entries(value).flatMap(([key, child]) =>
      typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
    );
  }
  expect(keys(ar.homepage)).toEqual(keys(en.homepage));
  expect(keys(ku.homepage)).toEqual(keys(en.homepage));
  for (const locale of ["ar", "ku"] as const) {
    expect(messages[locale].homepage.about.title).not.toBe(en.homepage.about.title);
    expect(messages[locale].homepage.join.member_description).not.toBe(en.homepage.join.member_description);
  }
});
