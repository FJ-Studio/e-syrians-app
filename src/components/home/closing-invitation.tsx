"use client";

import { Link } from "@/i18n/routing";
import { Button } from "@heroui/react";
import arrowRight from "@iconify-icons/heroicons/arrow-right";
import { Icon } from "@iconify/react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import styles from "./sections.module.css";

export default function ClosingInvitation() {
  const t = useTranslations("homepage.join");
  const { status } = useSession();
  const signedIn = status === "authenticated";
  return (
    <section id="join" aria-labelledby="home-join-title" className={styles.section}>
      <div className={styles.container}>
        <div className={styles.joinBanner}>
          <div className={styles.joinGlow} aria-hidden="true" />
          <div className={styles.joinCopy}>
            <h2 id="home-join-title">{t("title")}</h2>
            <p>{t(status === "unauthenticated" ? "guest_description" : "member_description")}</p>
          </div>
          <div className={styles.joinActions}>
            {status === "loading" ? (
              <Button isDisabled aria-busy="true" className={styles.joinButton}>
                {t("loading_action")}
              </Button>
            ) : (
              <Button as={Link} href={signedIn ? "/account" : "/auth/sign-in"} className={styles.joinButton}>
                {t(signedIn ? "member_action" : "guest_action")}
              </Button>
            )}
            <Link href="/polls" className={styles.joinSecondary}>
              {t("secondary")}
              <Icon icon={arrowRight} aria-hidden="true" className={styles.directionArrow} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
