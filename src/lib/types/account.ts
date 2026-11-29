import type { CommunityVerificationStatus } from "../community-verification";
import type { VerificationBadgeKind } from "../verification-badge";
import { CountryCode, Ethnicity, Gender, Province, ReligiousAffiliation } from "./misc";

export type ESUser = CommunityVerificationStatus & {
  id: string;
  uuid: string;
  name?: string;
  surname?: string;
  email: string;
  phone?: string;
  accessToken: string;
  /** Public presentation status on named profiles and authors. Not a permission. */
  verification_badge?: VerificationBadgeKind | null;
  /** Owner-only: whether a live document check was approved. Independent of community verification. */
  id_verification_approved?: boolean;
  verification_reason?: string;
  roles: Array<string>;
  permissions: Array<string>;
  gender?: Gender;
  /*
   * Owner-only post-2026-06. The same ESUser type is used for both
   * the owner's account dashboard (where they see + edit their own
   * full birth date) AND for public-profile renders (where the
   * field is now omitted by the backend for privacy — `birth_date`
   * is a common identity-challenge field at banks / gov agencies).
   * Public profile renders the derived `birth_year` (just below)
   * instead, which has no challenge value but preserves age-cohort
   * signal for verifiers.
   */
  birth_date?: string;
  birth_year?: number;
  hometown?: Province;
  ethnicity?: Ethnicity;
  basic_info_updates?: number;
  avatar?: string;
  national_id?: string;
  record_id?: string;
  country?: CountryCode;
  middle_name?: string;
  religious_affiliation?: ReligiousAffiliation;
  other_nationalities?: string;
  address?: string;
  shelter?: string;
  education_level?: string;
  languages?: string;
  skills?: string;
  source_of_income?: string;
  marital_status?: string;
  estimated_monthly_income?: string;
  number_of_dependents?: string;
  health_status?: string;
  health_insurance?: string;
  easy_access_to_healthcare_services?: string;
  more_info?: string;

  facebook_link?: string;
  twitter_link?: string;
  instagram_link?: string;
  linkedin_link?: string;
  youtube_link?: string;
  twitch_link?: string;
  tiktok_link?: string;
  website?: string;
  github_link?: string;
  snapchat_link?: string;
  pinterest_link?: string;

  email_verified_at?: string;
  phone_verified_at?: string;

  received_verification_email?: boolean;
  account_verified_email?: boolean;

  language?: string;
  province?: string;
  has_password?: boolean;

  /*
   * Two-stage account-deletion timestamps. Populated on the
   * `/users/me` response once the user requests deletion. Web
   * dashboard reads the pair to render a persistent banner + swap
   * the "Delete account" button for "Cancel deletion" in the
   * security section.
   */
  deletion_requested_at?: string | null;
  deletion_scheduled_for?: string | null;
};

export type UserSocialLinks = Pick<
  ESUser,
  | "facebook_link"
  | "twitter_link"
  | "instagram_link"
  | "linkedin_link"
  | "youtube_link"
  | "twitch_link"
  | "tiktok_link"
  | "website"
  | "github_link"
  | "snapchat_link"
  | "pinterest_link"
>;

/** A public author is not an authenticated account. Retained polls can outlive it. */
export type PublicUserReference = UserSocialLinks &
  Pick<ESUser, "name" | "surname" | "verification_badge"> & {
    uuid: string | null;
    is_deleted?: boolean;
    avatar?: string | null;
    hometown?: Province | null;
    gender?: Gender | null;
    created_at?: string | null;
  };

export type AppNotification = {
  id: string;
  type: string;
  data: {
    title?: string;
    body?: string;
    message?: string;
    type?: string;
    title_key?: string;
    body_key?: string;
    [key: string]: unknown;
  };
  read_at: string | null;
  created_at: string;
};

export type VerificationUser = {
  uuid?: string;
  name?: string;
  middle_name?: string;
  surname?: string;
  avatar?: string;
};

export type Verification = {
  id: string;
  created_at: string;
  user?: VerificationUser;
  verifier?: VerificationUser;
  cancelled_at: string;
  cancelation_payload?: {
    reason?: string;
  };
};
