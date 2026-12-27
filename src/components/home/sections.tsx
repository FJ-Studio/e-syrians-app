"use client";

import { Link } from "@/i18n/routing";
import { GOOGLE_PLAY_URL } from "@/lib/constants/misc";
import { Button, Card } from "@heroui/react";
import arrowDown from "@iconify-icons/heroicons/arrow-down";
import arrowRight from "@iconify-icons/heroicons/arrow-right";
import chartBar from "@iconify-icons/heroicons/chart-bar";
import clipboard from "@iconify-icons/heroicons/clipboard-document-list";
import identification from "@iconify-icons/heroicons/identification";
import information from "@iconify-icons/heroicons/information-circle";
import lightBulb from "@iconify-icons/heroicons/light-bulb";
import userGroup from "@iconify-icons/heroicons/user-group";
import googlePlay from "@iconify-icons/simple-icons/googleplay";
import { Icon } from "@iconify/react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import ThemedLogo from "../shared/themed-logo";
import ClosingInvitation from "./closing-invitation";
import styles from "./sections.module.css";

export const brandTags = { brand: (text: ReactNode) => <bdi dir="ltr">{text}</bdi> };

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.textLink}>
      {children}
      <Icon icon={arrowRight} aria-hidden="true" className={styles.directionArrow} />
    </Link>
  );
}

function CensusExample() {
  const t = useTranslations("homepage.examples");
  return (
    <figure className={styles.example} data-home-example="census">
      <figcaption className={styles.sampleTag}>{t("data_label")}</figcaption>
      <div className={styles.chartColumns}>
        <div className={styles.ageChart}>
          <h4>{t("ages")}</h4>
          <div className={styles.bars} aria-hidden="true">
            {[
              ["18–29", 72],
              ["30–44", 100],
              ["45–59", 53],
              ["60+", 29],
            ].map(([age, width]) => (
              <div className={styles.barRow} key={age}>
                <bdi dir="ltr">{age}</bdi>
                <span className={styles.barTrack}>
                  <span style={{ width: `${width}%` }} />
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.locationChart}>
          <h4>{t("location")}</h4>
          <div className={styles.locationContent}>
            <span className={styles.donut} aria-hidden="true" />
            <ul className={styles.legend}>
              <li>
                <span aria-hidden="true" />
                {t("in_syria")}
              </li>
              <li>
                <span aria-hidden="true" />
                {t("abroad")}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </figure>
  );
}

function PollExample() {
  const t = useTranslations("homepage.examples");
  return (
    <figure className={styles.example} data-home-example="poll">
      <figcaption className={styles.sampleTag}>{t("poll_label")}</figcaption>
      <div className={styles.exampleIdentity}>
        <div className={styles.exampleAuthor}>
          <span className={styles.avatar} aria-hidden="true">
            {t("poll_initials")}
          </span>
          <span>{t("poll_author")}</span>
        </div>
        <span className={styles.audience}>{t("audience")}</span>
      </div>
      <p className={styles.exampleTitle}>{t("question")}</p>
      <ul className={styles.options}>
        {(["option_1", "option_2", "option_3"] as const).map((key, index) => (
          <li key={key} className={index === 1 ? styles.selectedOption : undefined}>
            <span className={styles.radioDrawing} aria-hidden="true" />
            {t(key)}
          </li>
        ))}
      </ul>
    </figure>
  );
}

function IdeaExample() {
  const t = useTranslations("homepage.examples");
  return (
    <figure className={styles.example} data-home-example="idea">
      <figcaption className={styles.sampleTag}>{t("idea_label")}</figcaption>
      <div className={styles.exampleIdentity}>
        <div className={styles.exampleAuthor}>
          <span className={styles.avatar} aria-hidden="true">
            {t("idea_initials")}
          </span>
          <span>{t("idea_author")}</span>
        </div>
        <span className={styles.ideaBadge}>{t("idea_status")}</span>
      </div>
      <p className={styles.exampleTitle}>{t("idea_title")}</p>
      <p className={styles.ideaDescription}>{t("idea_description")}</p>
      <div className={styles.ideaProgress} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((step) => (
          <span key={step} />
        ))}
      </div>
      <div className={styles.exampleFooter}>
        <span className={styles.exampleAction}>{t("idea_action")}</span>
      </div>
    </figure>
  );
}

function PhoneDrawing() {
  return (
    <div className={styles.phoneArea} aria-hidden="true">
      <div className={styles.phone}>
        <div className={styles.phoneHeader}>
          <ThemedLogo width={34} height={28} />
          <span />
        </div>
        <div className={styles.phoneTitle} />
        {[0, 1].map((card) => (
          <div className={styles.phoneCard} key={card}>
            <span />
            <span />
            {[0, 1, 2].map((line) => (
              <i key={line} className={card === 0 && line === 1 ? styles.phoneSelected : undefined} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomepageSections() {
  const t = useTranslations("homepage");
  return (
    <div className={styles.shell} data-homepage-sections>
      <div className={styles.decorations} aria-hidden="true">
        <div className={styles.grid} />
        <div className={styles.glowStart} />
        <div className={styles.glowEnd} />
      </div>
      <section id="about" aria-labelledby="home-about-title" className={`${styles.section} ${styles.about}`}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>{t("about.label")}</p>
          <div className={styles.aboutLayout}>
            <h2 id="home-about-title" className={styles.heading}>
              {t("about.title")}
            </h2>
            <div className={styles.aboutCopy}>
              <p className={`${styles.lead} ${styles.intro}`}>{t.rich("about.intro", brandTags)}</p>
              <p className={styles.lead}>{t("about.description")}</p>
              <Button
                as="a"
                href="#ways"
                color="primary"
                className={styles.exploreButton}
                endContent={<Icon icon={arrowDown} aria-hidden="true" className={styles.linkIcon} />}
              >
                {t("about.action")}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section id="ways" aria-labelledby="home-ways-title" className={styles.section}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>{t("ways.label")}</p>
          <h2 id="home-ways-title" className={styles.heading}>
            {t("ways.title")}
          </h2>
          <div className={styles.featureRow}>
            <div className={styles.featureCopy}>
              <div className={styles.featureGroup}>
                <span className={styles.iconTile}>
                  <Icon icon={chartBar} aria-hidden="true" />
                </span>
                <span>{t("ways.census.group")}</span>
              </div>
              <h3 className={styles.featureHeading}>{t("ways.census.title")}</h3>
              <p className={styles.lead}>{t("ways.census.description")}</p>
              <TextLink href="/census">{t("ways.census.action")}</TextLink>
            </div>
            <div className={styles.featurePreview}>
              <CensusExample />
            </div>
          </div>
          <div className={`${styles.featureRow} ${styles.reversedRow}`}>
            <div className={styles.featureCopy}>
              <div className={styles.featureGroup}>
                <span className={styles.iconTile}>
                  <Icon icon={clipboard} aria-hidden="true" />
                </span>
                <span>{t("ways.polls.group")}</span>
              </div>
              <h3 className={styles.featureHeading}>{t("ways.polls.title")}</h3>
              <p className={styles.lead}>{t("ways.polls.description")}</p>
              <div className={styles.audienceCopy}>
                <h4>{t("ways.polls.audience_title")}</h4>
                <p>{t("ways.polls.audience_description")}</p>
              </div>
              <TextLink href="/polls">{t("ways.polls.action")}</TextLink>
            </div>
            <div className={styles.featurePreview}>
              <PollExample />
              <p className={styles.caption}>{t("ways.polls.caption")}</p>
            </div>
          </div>
          <div className={styles.featureRow}>
            <div className={styles.featureCopy}>
              <div className={styles.featureGroup}>
                <span className={styles.iconTile}>
                  <Icon icon={lightBulb} aria-hidden="true" />
                </span>
                <span>{t("ways.platform.group")}</span>
              </div>
              <h3 className={styles.featureHeading}>{t.rich("ways.platform.title", brandTags)}</h3>
              <p className={styles.lead}>{t("ways.platform.description")}</p>
              <TextLink href="/feature-requests">{t("ways.platform.action")}</TextLink>
            </div>
            <div className={styles.featurePreview}>
              <IdeaExample />
            </div>
          </div>
        </div>
      </section>

      <section id="trust" aria-labelledby="home-trust-title" className={styles.section}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>{t("trust.label")}</p>
          <h2 id="home-trust-title" className={styles.heading}>
            {t("trust.title")}
          </h2>
          <div className={styles.trustComparison}>
            <Card as="article" shadow="none" className={styles.trustCard} aria-labelledby="home-community-title">
              <div className={`${styles.trustHeader} ${styles.communityHeader}`}>
                <span className={styles.solidIcon}>
                  <Icon icon={userGroup} aria-hidden="true" />
                </span>
                <div>
                  <h3 id="home-community-title">{t("trust.community.title")}</h3>
                  <p>{t("trust.community.subtitle")}</p>
                </div>
              </div>
              <div className={styles.trustBody}>
                <p>{t("trust.community.description")}</p>
                <div className={styles.trustHelp}>
                  <h4>{t("trust.community.prompt")}</h4>
                  <p>{t("trust.community.help")}</p>
                </div>
              </div>
            </Card>
            <span className={styles.notEqual} aria-hidden="true">
              ≠
            </span>
            <Card as="article" shadow="none" className={styles.trustCard} aria-labelledby="home-identity-title">
              <div className={`${styles.trustHeader} ${styles.identityHeader}`}>
                <span className={styles.outlinedIcon}>
                  <Icon icon={identification} aria-hidden="true" />
                </span>
                <div>
                  <h3 id="home-identity-title">{t("trust.identity.title")}</h3>
                  <p>{t("trust.identity.subtitle")}</p>
                </div>
              </div>
              <div className={styles.trustBody}>
                <p>{t.rich("trust.identity.description", brandTags)}</p>
                <div className={styles.trustHelp}>
                  <h4>{t("trust.identity.prompt")}</h4>
                  <p>{t.rich("trust.identity.help", brandTags)}</p>
                </div>
              </div>
            </Card>
          </div>
          <div className={styles.trustFootnote}>
            <p>
              <Icon icon={information} aria-hidden="true" />
              <span>{t("trust.note")}</span>
            </p>
            <TextLink href="/faq">{t("trust.action")}</TextLink>
          </div>
        </div>
      </section>

      <section id="apps" aria-labelledby="home-apps-title" className={styles.section}>
        <div className={`${styles.container} ${styles.appsLayout}`}>
          <div className={styles.appsCopy}>
            <p className={styles.eyebrow}>{t("apps.label")}</p>
            <h2 id="home-apps-title" className={styles.heading}>
              {t.rich("apps.title", brandTags)}
            </h2>
            <p className={styles.lead}>{t.rich("apps.description", brandTags)}</p>
            <Button
              as="a"
              href={GOOGLE_PLAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              variant="bordered"
              className={styles.playButton}
              startContent={<Icon icon={googlePlay} aria-hidden="true" className={styles.linkIcon} />}
            >
              {t.rich("apps.action", brandTags)}
            </Button>
            <p className={styles.iosNote}>{t.rich("apps.ios_coming_soon", brandTags)}</p>
          </div>
          <PhoneDrawing />
        </div>
      </section>
      <ClosingInvitation />
    </div>
  );
}
