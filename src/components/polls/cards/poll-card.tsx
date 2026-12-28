"use client";
import ShortUserSummary from "@/components/census/cards/short-summary";
import useCannotVoteReasons from "@/components/hooks/localization/cannot-vote";
import useCountries from "@/components/hooks/localization/country";
import useEthnicity from "@/components/hooks/localization/ethnicity";
import useGender from "@/components/hooks/localization/gender";
import useProvinces from "@/components/hooks/localization/provinces";
import useReligiousAffiliation from "@/components/hooks/localization/religious_affiliation";
import useServerError from "@/components/hooks/localization/server-errors";
import { VerificationBadge } from "@/components/shared/verification-badge";
import { isCommunityVerified } from "@/lib/community-verification";
import { MAX_AUDIENCE_AGE, MIN_AUDIENCE_AGE } from "@/lib/constants/census";
import { ibm } from "@/lib/fonts/fonts";
import { generateToken } from "@/lib/recaptcha";
import { isMissingAudience, PollAudienceSavedListSummary } from "@/lib/types/audience";
import { AudienceFailure, Poll, PollAudience } from "@/lib/types/polls";
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  CheckboxGroup,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Snippet,
  Spinner,
  useDisclosure,
} from "@heroui/react";
import calendarDaysIcon from "@iconify-icons/heroicons/calendar-days";
import ellipsisVerticalIcon from "@iconify-icons/heroicons/ellipsis-vertical";
import handThumbDownIcon from "@iconify-icons/heroicons/hand-thumb-down";
import handThumbUpIcon from "@iconify-icons/heroicons/hand-thumb-up";
import shareIcon from "@iconify-icons/heroicons/share";
import userIcon from "@iconify-icons/heroicons/user";
import userGroupIcon from "@iconify-icons/heroicons/user-group";
import { Icon } from "@iconify/react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { FC, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import PollOptionRow from "./poll-option-row";
import VotersModal from "./voters-modal";

type Props = {
  poll: Poll;
  mode?: "full" | "compact";
};

/**
 * Map a per-criterion audience failure to the cannot-vote reason key
 * used by the localization hook. `unauthenticated` is handled separately
 * via the auth status check.
 */
const failureToReasonKey: Record<
  Exclude<AudienceFailure, "unauthenticated">,
  | "age"
  | "gender"
  | "country"
  | "hometown"
  | "religious_affiliation"
  | "ethnicity"
  | "province"
  | "not_in_allowed_voters"
> = {
  not_in_allowed_voters: "not_in_allowed_voters",
  birth_date_missing: "age",
  age_min: "age",
  age_max: "age",
  gender: "gender",
  gender_missing: "gender",
  country: "country",
  country_missing: "country",
  hometown: "hometown",
  hometown_missing: "hometown",
  religious_affiliation: "religious_affiliation",
  religious_affiliation_missing: "religious_affiliation",
  ethnicity: "ethnicity",
  ethnicity_missing: "ethnicity",
  province: "province",
  province_missing: "province",
};

const PollFullCard: FC<Props> = ({ poll }) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const { isOpen: isVotersOpen, onOpen: onVotersOpen, onOpenChange: onVotersOpenChange } = useDisclosure();
  const [modalSection, setModalSection] = useState<"author" | "timeline" | "audience" | "share" | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [selectedOptionText, setSelectedOptionText] = useState("");

  const pollUrl = useMemo(() => {
    return `${process.env.NEXT_PUBLIC_DOMAIN_URL}/polls/${poll.id}`;
  }, [poll]);

  // Either shape may come back from `/api/polls/audience` depending on
  // how the poll is gated: legacy / demographic polls return the
  // `PollAudience` block, saved-list polls return
  // `PollAudienceSavedListSummary` (`{ audience: { uuid, name, … } }`
  // OR `{ audience: { status: "missing" } }` when the referenced
  // audience has since been soft-deleted). Rendering must branch on
  // the presence of the nested `audience` key before reading
  // demographic fields — otherwise `audience.age_range.min` throws.
  const [audience, setAudience] = useState<PollAudience | PollAudienceSavedListSummary | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [audienceError, setAudienceError] = useState<string | null>(null);

  useEffect(() => {
    if (modalSection) {
      onOpen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalSection]);

  useEffect(() => {
    if (modalSection !== "audience" || audience) return;
    let cancelled = false;
    (async () => {
      setAudienceLoading(true);
      setAudienceError(null);
      try {
        const res = await fetch(`/api/polls/audience?poll_id=${encodeURIComponent(poll.id)}`);
        if (cancelled) return;
        if (!res.ok) {
          setAudienceError("audienceLoadFailed");
          return;
        }
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        const data = json?.data ?? json;
        if (!data) {
          setAudienceError("audienceLoadFailed");
          return;
        }
        setAudience(data);
      } catch {
        if (!cancelled) setAudienceError("audienceLoadFailed");
      } finally {
        if (!cancelled) setAudienceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modalSection, audience, poll.id]);

  const [localPoll, setLocalPoll] = useState<Poll>(poll);
  const cannotVoteReasons = useCannotVoteReasons();
  const [loading, setLoading] = useState(false);
  const serverErrors = useServerError();
  const [selectedOptions, setSelectedOptions] = useState<Array<string>>(localPoll.selected_options ?? []);

  const { user } = localPoll;
  const t = useTranslations("polls");
  const hasAuthor = !!user?.uuid && !user.is_deleted;
  const authorName = hasAuthor ? [user.name, user.surname].filter(Boolean).join(" ") : t("deletedUser");
  const { data: session, status } = useSession();
  const communityVerified = isCommunityVerified(session?.user);
  const genderLabels = useGender();
  const countryLabels = useCountries();
  const provinceLabels = useProvinces();
  const ethnicityLabels = useEthnicity();
  const religiousAffiliationLabels = useReligiousAffiliation();

  const handleSelectionChange = (value: string[]) => {
    if (value.length > localPoll.max_selections) {
      toast.warning(t("maxSelections", { max: localPoll.max_selections }));
      setSelectedOptions(value.slice(-localPoll.max_selections));
    } else {
      setSelectedOptions(value);
    }
  };

  const vote = async () => {
    if (!communityVerified) return;
    if (selectedOptions.length === 0) {
      toast.warning(t("noOptionSelected"));
      return;
    }
    setLoading(true);
    const token = await generateToken("poll_vote");
    const req = await fetch(`/api/polls/vote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        poll_id: localPoll.id,
        poll_option_id: selectedOptions,
        recaptcha_token: token,
      }),
    });
    if (req.ok) {
      toast.success(t("voteSuccess"));
      setLocalPoll((prevPoll) => ({
        ...prevPoll,
        has_voted: true,
        selected_options: selectedOptions,
      }));
    } else {
      const data = await req.json();
      const messages: string[] = data?.messages ?? [];
      const localized = messages.map((msg: string) => serverErrors(msg));
      toast.error(localized.join("\n") || t("error"));
    }
    setLoading(false);
  };

  const reactToPoll = async (reaction: "up" | "down") => {
    if (!communityVerified) return;
    if ((localPoll.has_downvoted && reaction === "down") || (localPoll.has_upvoted && reaction === "up")) {
      toast.warning(t("alreadyReacted"));
      return;
    }
    setLoading(true);
    const token = await generateToken("poll_vote");
    const req = await fetch(`/api/polls/react`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        poll_id: localPoll.id,
        reaction,
        recaptcha_token: token,
      }),
    });
    if (req.ok) {
      toast.success(t("reactSuccess"));
      setLocalPoll((prevPoll) => {
        // if the user has already reacted, remove the reaction
        let newUps = prevPoll.ups_count ?? 0;
        let newDowns = prevPoll.downs_count ?? 0;
        if (localPoll.has_upvoted) {
          newUps -= 1;
          if (localPoll.has_downvoted) {
            newDowns -= 1;
          }
        }
        if (localPoll.has_downvoted) {
          newDowns -= 1;
          if (localPoll.has_upvoted) {
            newUps -= 1;
          }
        }
        return {
          ...prevPoll,
          has_downvoted: reaction === "down",
          has_upvoted: reaction === "up",
          ups_count: reaction === "up" ? newUps + 1 : newUps,
          downs_count: reaction === "down" ? newDowns + 1 : newDowns,
          has_reacted: true,
        };
      });
    } else {
      const data = await req.json();
      toast.error(serverErrors(data?.messages?.[0] ?? "unknownError"));
    }
    setLoading(false);
  };

  const pollExpired = useMemo(() => {
    return new Date(localPoll.end_date) < new Date();
  }, [localPoll.end_date]);

  const canVote = useMemo(() => {
    return (
      status === "authenticated" &&
      communityVerified &&
      !localPoll.has_voted &&
      localPoll.is_in_audience &&
      !pollExpired
    );
  }, [localPoll.is_in_audience, localPoll.has_voted, status, communityVerified, pollExpired]);

  return (
    <>
      <Card className="p-3">
        <CardHeader className="justify-beteen flex items-center gap-2">
          <Avatar
            src={hasAuthor ? (user.avatar ?? undefined) : undefined}
            className="min-h-10 min-w-10"
            alt={authorName}
            title={authorName}
          />
          <div className="flex min-w-0 flex-1 items-end gap-1">
            <Link className="flex min-w-0 flex-col" href={`/polls/${localPoll.id}`}>
              <span className="text-default-500 text-tiny font-normal">
                {new Date(localPoll.created_at).toLocaleDateString()}
              </span>
              <span className="font-medium wrap-break-word">{authorName}</span>
            </Link>
            <VerificationBadge kind={hasAuthor ? user.verification_badge : null} />
          </div>
          <Dropdown>
            <DropdownTrigger>
              <Icon icon={ellipsisVerticalIcon} className="text-default-700 h-6 w-6 cursor-pointer" />
            </DropdownTrigger>
            <DropdownMenu>
              {hasAuthor ? (
                <DropdownItem
                  key="author"
                  startContent={<Icon icon={userIcon} className="size-5" />}
                  onPress={() => setModalSection("author")}
                >
                  {t("actions.author")}
                </DropdownItem>
              ) : null}
              <DropdownItem
                key="timeline"
                startContent={<Icon icon={calendarDaysIcon} className="size-5" />}
                onPress={() => setModalSection("timeline")}
              >
                {t("actions.timeline")}
              </DropdownItem>
              <DropdownItem
                key="audience"
                startContent={<Icon icon={userGroupIcon} className="size-5" />}
                onPress={() => setModalSection("audience")}
              >
                {t("actions.audience")}
              </DropdownItem>
              <DropdownItem
                key="share"
                startContent={<Icon icon={shareIcon} className="size-5" />}
                onPress={() => setModalSection("share")}
              >
                {t("actions.share")}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        </CardHeader>
        <CardBody className="items-start space-y-2 text-start">
          <p>{localPoll.question}</p>

          <CheckboxGroup
            classNames={{
              base: "w-full",
            }}
            value={selectedOptions}
            onChange={handleSelectionChange}
            isReadOnly={!canVote}
          >
            {localPoll.options.map((option) => (
              <PollOptionRow
                key={option.id}
                option={option.option_text}
                value={option.id}
                percentage={option.percentage ?? 0}
                votersPreview={option.voters_preview}
                votersAreVisible={localPoll.voters_are_visible}
                votesCount={option.votes_count}
                onShowVoters={() => {
                  setSelectedOptionId(option.id);
                  setSelectedOptionText(option.option_text);
                  onVotersOpen();
                }}
              />
            ))}
          </CheckboxGroup>
          <p className="text-default-500 mt-2 text-sm">
            {t("voters_count", { count: localPoll?.unique_voters_count ?? 0 })}
          </p>
        </CardBody>
        <CardFooter className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              startContent={<Icon icon={handThumbUpIcon} className="h-6 w-6" />}
              isDisabled={status !== "authenticated" || !communityVerified || loading}
              onPress={() => reactToPoll("up")}
              color={localPoll.has_upvoted ? "primary" : "default"}
            >
              {localPoll.ups_count}
            </Button>
            <Button
              size="sm"
              startContent={<Icon icon={handThumbDownIcon} className="h-6 w-6" />}
              isDisabled={status !== "authenticated" || !communityVerified || loading}
              onPress={() => reactToPoll("down")}
              color={localPoll.has_downvoted ? "primary" : "default"}
            >
              {localPoll.downs_count}
            </Button>
          </div>
          {canVote ? (
            <Button
              size="sm"
              color="primary"
              onPress={vote}
              isDisabled={loading}
              isLoading={loading}
              className="bg-[#50c0a9] px-8 text-sm"
            >
              {t("vote")}
            </Button>
          ) : (
            <Popover>
              <PopoverTrigger>
                <Button size="sm" color="default">
                  {t("vote")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="items-start p-3 text-start">
                <span className="text-start font-medium">{t("cannotVote")}</span>
                {status === "unauthenticated" && (
                  <p className="w-full text-start">- {cannotVoteReasons.unauthorized}</p>
                )}
                {status === "authenticated" && !communityVerified && (
                  <p className="w-full text-start">- {serverErrors("you_are_not_verified")}</p>
                )}
                {localPoll.is_in_audience === false &&
                  status === "authenticated" &&
                  (() => {
                    const specificFailures = localPoll.audience_failures.filter(
                      (f): f is Exclude<AudienceFailure, "unauthenticated"> => f !== "unauthenticated",
                    );
                    const reasonKeys = Array.from(new Set(specificFailures.map((f) => failureToReasonKey[f])));
                    if (reasonKeys.length === 0) {
                      return <p className="w-full text-start">- {cannotVoteReasons.not_in_audience}</p>;
                    }
                    return reasonKeys.map((key) => (
                      <p key={key} className="w-full text-start">
                        - {cannotVoteReasons[key]}
                      </p>
                    ));
                  })()}
                {localPoll.has_voted && <p className="w-full text-start">- {cannotVoteReasons.has_voted}</p>}
                {pollExpired && <p className="w-full text-start">- {cannotVoteReasons.poll_expired}</p>}
              </PopoverContent>
            </Popover>
          )}
        </CardFooter>
      </Card>
      <Modal isOpen={isOpen} onOpenChange={onOpenChange} onClose={() => setModalSection(null)}>
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                <h3 className="text-lg font-medium">
                  {modalSection === "author"
                    ? t("actions.author")
                    : modalSection === "timeline"
                      ? t("actions.timeline")
                      : modalSection === "audience"
                        ? t("actions.audience")
                        : modalSection === "share"
                          ? t("actions.share")
                          : ""}
                </h3>
              </ModalHeader>
              <ModalBody>
                {modalSection === "author" && hasAuthor && <ShortUserSummary user={user} />}
                {modalSection === "timeline" && (
                  <>
                    <p>
                      <span className="font-medium">{t("publishDate")}</span>:{" "}
                      {new Date(localPoll.created_at).toLocaleDateString()}
                    </p>
                    <p>
                      <span className="font-medium">{t("votingPeriod")}</span>:{" "}
                      {t.rich("postedBy", {
                        start_date: new Date(localPoll.start_date).toLocaleDateString(),
                        end_date: new Date(localPoll.end_date).toLocaleDateString(),
                      })}
                    </p>
                  </>
                )}
                {modalSection === "audience" &&
                  (audienceLoading ? (
                    <div className="flex justify-center py-4">
                      <Spinner size="md" />
                    </div>
                  ) : audienceError ? (
                    <p className="text-danger-500 py-2 text-center text-sm">{t("audienceLoadFailed")}</p>
                  ) : audience && "audience" in audience ? (
                    // Saved-list poll: `/polls/audience` returned the
                    // summary shape. Render name + entry counts (or a
                    // "list was removed" note if the audience has been
                    // soft-deleted since). Demographic fields are not
                    // present on this shape, so DON'T fall through to
                    // the age/gender/country block below.
                    <div className="space-y-2">
                      {isMissingAudience(audience.audience) ? (
                        <p className="text-default-500 text-sm">{t("audienceMissing")}</p>
                      ) : (
                        <>
                          <p>
                            <span className="font-medium">{t("audienceSavedListName")}</span>: {audience.audience.name}
                          </p>
                          <p className="text-default-500 text-sm">
                            {t("audienceSavedListCounts", {
                              resolved: audience.audience.entries_resolved_count,
                              total: audience.audience.entries_total_count,
                            })}
                          </p>
                        </>
                      )}
                    </div>
                  ) : audience ? (
                    <div className="space-y-2">
                      <>
                        <p>
                          <span className="font-medium">{t("ageRange")}</span>:{" "}
                          {audience.age_range.min === MIN_AUDIENCE_AGE && audience.age_range.max === MAX_AUDIENCE_AGE
                            ? t("noLimit")
                            : t("ageRangeBetween", {
                                min: audience.age_range.min,
                                max: audience.age_range.max,
                              })}
                        </p>
                        <p>
                          <span className="font-medium">{t("gender")}</span>:{" "}
                          {audience.gender.length === 0
                            ? t("noLimit")
                            : audience.gender.map((g) => genderLabels[g as keyof typeof genderLabels] ?? g).join(", ")}
                        </p>
                        <p>
                          <span className="font-medium">{t("country")}</span>:{" "}
                          {audience.country.length === 0
                            ? t("noLimit")
                            : audience.country
                                .map((c) => countryLabels[c as keyof typeof countryLabels] ?? c)
                                .join(", ")}
                        </p>
                        <p>
                          <span className="font-medium">{t("province")}</span>:{" "}
                          {audience.province.length === 0
                            ? t("noLimit")
                            : audience.province
                                .map((p) => provinceLabels[p as keyof typeof provinceLabels] ?? p)
                                .join(", ")}
                        </p>
                        <p>
                          <span className="font-medium">{t("hometown")}</span>:{" "}
                          {audience.hometown.length === 0 ? t("noLimit") : audience.hometown.join(", ")}
                        </p>
                        <p>
                          <span className="font-medium">{t("ethnicity")}</span>:{" "}
                          {audience.ethnicity.length === 0
                            ? t("noLimit")
                            : audience.ethnicity
                                .map((e) => ethnicityLabels[e as keyof typeof ethnicityLabels] ?? e)
                                .join(", ")}
                        </p>
                        <p>
                          <span className="font-medium">{t("religiousAffiliation")}</span>:{" "}
                          {audience.religious_affiliation.length === 0
                            ? t("noLimit")
                            : audience.religious_affiliation
                                .map(
                                  (r) => religiousAffiliationLabels[r as keyof typeof religiousAffiliationLabels] ?? r,
                                )
                                .join(", ")}
                        </p>
                      </>
                    </div>
                  ) : null)}
                {modalSection === "share" && (
                  <div className="grid grid-cols-2 flex-wrap gap-4">
                    <Button
                      // className="bg-blue-600 text-white"
                      as={Link}
                      target="_blank"
                      href={`https://www.facebook.com/sharer/sharer.php?u=${pollUrl}`}
                    >
                      {t("share.facebook")}
                    </Button>
                    <Button
                      // className="bg-black text-white"
                      as={Link}
                      target="_blank"
                      href={`https://twitter.com/intent/tweet?url=${pollUrl}`}
                    >
                      {t("share.x")}
                    </Button>
                    <Button
                      // className="bg-[#25d366] text-white"
                      as={Link}
                      target="_blank"
                      href={`https://wa.me/?text=${pollUrl}`}
                    >
                      {t("share.whatsapp")}
                    </Button>
                    <Button
                      // className="bg-[#0a66c2] text-white"
                      as={Link}
                      target="_blank"
                      href={`https://www.linkedin.com/sharing/share-offsite/?url=${pollUrl}`}
                    >
                      {t("share.linkedin")}
                    </Button>
                    {/* <Button
                      // className="bg-[#DB4437] text-white"
                      as={Link}
                      href={`mailto:?subject=E-SYRIANS&body=${pollUrl}`}
                    >
                      {t("share.mail")}
                    </Button> */}
                    <Snippet
                      className="col-span-2"
                      classNames={{
                        pre: `${ibm.className}`,
                      }}
                      hideSymbol
                      codeString={pollUrl}
                    >
                      {/* {t("share.copy")} */}
                      {pollUrl}
                    </Snippet>
                  </div>
                )}
              </ModalBody>
              <ModalFooter className="flex justify-start">
                <Button onPress={onClose} color="danger">
                  {t("close")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
      {localPoll.voters_are_visible && (
        <VotersModal
          isOpen={isVotersOpen}
          onOpenChange={onVotersOpenChange}
          optionId={selectedOptionId}
          optionText={selectedOptionText}
        />
      )}
    </>
  );
};

export default PollFullCard;
