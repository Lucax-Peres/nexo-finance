import type { ComponentType, SVGAttributes } from "react";
import type { IconWeight } from "@phosphor-icons/react";
import { ArrowCounterClockwiseIcon as PArrowCounterClockwise } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { ArrowDownLeftIcon as PArrowDownLeft } from "@phosphor-icons/react/dist/ssr/ArrowDownLeft";
import { ArrowDownRightIcon as PArrowDownRight } from "@phosphor-icons/react/dist/ssr/ArrowDownRight";
import { ArrowLeftIcon as PArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { ArrowRightIcon as PArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { ArrowSquareOutIcon as PArrowSquareOut } from "@phosphor-icons/react/dist/ssr/ArrowSquareOut";
import { ArrowUpRightIcon as PArrowUpRight } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { ArrowsClockwiseIcon as PArrowsClockwise } from "@phosphor-icons/react/dist/ssr/ArrowsClockwise";
import { ArrowsDownUpIcon as PArrowsDownUp } from "@phosphor-icons/react/dist/ssr/ArrowsDownUp";
import { ArrowsLeftRightIcon as PArrowsLeftRight } from "@phosphor-icons/react/dist/ssr/ArrowsLeftRight";
import { BankIcon as PBank } from "@phosphor-icons/react/dist/ssr/Bank";
import { BellIcon as PBell } from "@phosphor-icons/react/dist/ssr/Bell";
import { BellRingingIcon as PBellRinging } from "@phosphor-icons/react/dist/ssr/BellRinging";
import { BellSlashIcon as PBellSlash } from "@phosphor-icons/react/dist/ssr/BellSlash";
import { BookOpenIcon as PBookOpen } from "@phosphor-icons/react/dist/ssr/BookOpen";
import { BookmarkSimpleIcon as PBookmarkSimple } from "@phosphor-icons/react/dist/ssr/BookmarkSimple";
import { CalculatorIcon as PCalculator } from "@phosphor-icons/react/dist/ssr/Calculator";
import { CalendarBlankIcon as PCalendarBlank } from "@phosphor-icons/react/dist/ssr/CalendarBlank";
import { CalendarCheckIcon as PCalendarCheck } from "@phosphor-icons/react/dist/ssr/CalendarCheck";
import { CalendarDotsIcon as PCalendarDots } from "@phosphor-icons/react/dist/ssr/CalendarDots";
import { CalendarPlusIcon as PCalendarPlus } from "@phosphor-icons/react/dist/ssr/CalendarPlus";
import { CameraIcon as PCamera } from "@phosphor-icons/react/dist/ssr/Camera";
import { CarIcon as PCar } from "@phosphor-icons/react/dist/ssr/Car";
import { CaretDownIcon as PCaretDown } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { CaretLeftIcon as PCaretLeft } from "@phosphor-icons/react/dist/ssr/CaretLeft";
import { CaretRightIcon as PCaretRight } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { CaretUpIcon as PCaretUp } from "@phosphor-icons/react/dist/ssr/CaretUp";
import { ChartBarIcon as PChartBar } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { ChartLineUpIcon as PChartLineUp } from "@phosphor-icons/react/dist/ssr/ChartLineUp";
import { CheckIcon as PCheck } from "@phosphor-icons/react/dist/ssr/Check";
import { CheckCircleIcon as PCheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { CircleHalfIcon as PCircleHalf } from "@phosphor-icons/react/dist/ssr/CircleHalf";
import { CircleNotchIcon as PCircleNotch } from "@phosphor-icons/react/dist/ssr/CircleNotch";
import { ConfettiIcon as PConfetti } from "@phosphor-icons/react/dist/ssr/Confetti";
import { CopyIcon as PCopy } from "@phosphor-icons/react/dist/ssr/Copy";
import { CreditCardIcon as PCreditCard } from "@phosphor-icons/react/dist/ssr/CreditCard";
import { CurrencyEurIcon as PCurrencyEur } from "@phosphor-icons/react/dist/ssr/CurrencyEur";
import { DeviceMobileIcon as PDeviceMobile } from "@phosphor-icons/react/dist/ssr/DeviceMobile";
import { DotsThreeIcon as PDotsThree } from "@phosphor-icons/react/dist/ssr/DotsThree";
import { DownloadSimpleIcon as PDownloadSimple } from "@phosphor-icons/react/dist/ssr/DownloadSimple";
import { EnvelopeSimpleIcon as PEnvelopeSimple } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { EyeIcon as PEye } from "@phosphor-icons/react/dist/ssr/Eye";
import { EyeSlashIcon as PEyeSlash } from "@phosphor-icons/react/dist/ssr/EyeSlash";
import { FileXlsIcon as PFileXls } from "@phosphor-icons/react/dist/ssr/FileXls";
import { FingerprintIcon as PFingerprint } from "@phosphor-icons/react/dist/ssr/Fingerprint";
import { ForkKnifeIcon as PForkKnife } from "@phosphor-icons/react/dist/ssr/ForkKnife";
import { FunnelSimpleIcon as PFunnelSimple } from "@phosphor-icons/react/dist/ssr/FunnelSimple";
import { GearIcon as PGear } from "@phosphor-icons/react/dist/ssr/Gear";
import { HandHeartIcon as PHandHeart } from "@phosphor-icons/react/dist/ssr/HandHeart";
import { HashIcon as PHash } from "@phosphor-icons/react/dist/ssr/Hash";
import { HeartIcon as PHeart } from "@phosphor-icons/react/dist/ssr/Heart";
import { HouseIcon as PHouse } from "@phosphor-icons/react/dist/ssr/House";
import { ImageIcon as PImage } from "@phosphor-icons/react/dist/ssr/Image";
import { InfoIcon as PInfo } from "@phosphor-icons/react/dist/ssr/Info";
import { KeyIcon as PKey } from "@phosphor-icons/react/dist/ssr/Key";
import { LightningIcon as PLightning } from "@phosphor-icons/react/dist/ssr/Lightning";
import { LinkBreakIcon as PLinkBreak } from "@phosphor-icons/react/dist/ssr/LinkBreak";
import { ListIcon as PList } from "@phosphor-icons/react/dist/ssr/List";
import { LockIcon as PLock } from "@phosphor-icons/react/dist/ssr/Lock";
import { LockKeyIcon as PLockKey } from "@phosphor-icons/react/dist/ssr/LockKey";
import { MagnifyingGlassIcon as PMagnifyingGlass } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { MicrophoneIcon as PMicrophone } from "@phosphor-icons/react/dist/ssr/Microphone";
import { MoneyIcon as PMoney } from "@phosphor-icons/react/dist/ssr/Money";
import { MoonIcon as PMoon } from "@phosphor-icons/react/dist/ssr/Moon";
import { NoteIcon as PNote } from "@phosphor-icons/react/dist/ssr/Note";
import { PaperPlaneTiltIcon as PPaperPlaneTilt } from "@phosphor-icons/react/dist/ssr/PaperPlaneTilt";
import { PaperclipIcon as PPaperclip } from "@phosphor-icons/react/dist/ssr/Paperclip";
import { PencilSimpleIcon as PPencilSimple } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { PercentIcon as PPercent } from "@phosphor-icons/react/dist/ssr/Percent";
import { PiggyBankIcon as PPiggyBank } from "@phosphor-icons/react/dist/ssr/PiggyBank";
import { PlusIcon as PPlus } from "@phosphor-icons/react/dist/ssr/Plus";
import { QrCodeIcon as PQrCode } from "@phosphor-icons/react/dist/ssr/QrCode";
import { QuestionIcon as PQuestion } from "@phosphor-icons/react/dist/ssr/Question";
import { ReceiptIcon as PReceipt } from "@phosphor-icons/react/dist/ssr/Receipt";
import { RepeatIcon as PRepeat } from "@phosphor-icons/react/dist/ssr/Repeat";
import { RepeatOnceIcon as PRepeatOnce } from "@phosphor-icons/react/dist/ssr/RepeatOnce";
import { ScalesIcon as PScales } from "@phosphor-icons/react/dist/ssr/Scales";
import { SealCheckIcon as PSealCheck } from "@phosphor-icons/react/dist/ssr/SealCheck";
import { ShieldCheckIcon as PShieldCheck } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { ShoppingBagIcon as PShoppingBag } from "@phosphor-icons/react/dist/ssr/ShoppingBag";
import { SignInIcon as PSignIn } from "@phosphor-icons/react/dist/ssr/SignIn";
import { SignOutIcon as PSignOut } from "@phosphor-icons/react/dist/ssr/SignOut";
import { SlidersHorizontalIcon as PSlidersHorizontal } from "@phosphor-icons/react/dist/ssr/SlidersHorizontal";
import { SparkleIcon as PSparkle } from "@phosphor-icons/react/dist/ssr/Sparkle";
import { SquaresFourIcon as PSquaresFour } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { SunIcon as PSun } from "@phosphor-icons/react/dist/ssr/Sun";
import { TagIcon as PTag } from "@phosphor-icons/react/dist/ssr/Tag";
import { TargetIcon as PTarget } from "@phosphor-icons/react/dist/ssr/Target";
import { TelevisionIcon as PTelevision } from "@phosphor-icons/react/dist/ssr/Television";
import { TrashIcon as PTrash } from "@phosphor-icons/react/dist/ssr/Trash";
import { TrendDownIcon as PTrendDown } from "@phosphor-icons/react/dist/ssr/TrendDown";
import { TrendUpIcon as PTrendUp } from "@phosphor-icons/react/dist/ssr/TrendUp";
import { TrophyIcon as PTrophy } from "@phosphor-icons/react/dist/ssr/Trophy";
import { UploadSimpleIcon as PUploadSimple } from "@phosphor-icons/react/dist/ssr/UploadSimple";
import { UserMinusIcon as PUserMinus } from "@phosphor-icons/react/dist/ssr/UserMinus";
import { UserPlusIcon as PUserPlus } from "@phosphor-icons/react/dist/ssr/UserPlus";
import { UsersIcon as PUsers } from "@phosphor-icons/react/dist/ssr/Users";
import { WalletIcon as PWallet } from "@phosphor-icons/react/dist/ssr/Wallet";
import { WarningIcon as PWarning } from "@phosphor-icons/react/dist/ssr/Warning";
import { XIcon as PX } from "@phosphor-icons/react/dist/ssr/X";

/** Props every icon of the app takes (a thin subset of what Phosphor accepts). */
export type IconProps = {
  size?: number;
  className?: string;
  /** Lucide-era stroke width, mapped onto a Phosphor weight. */
  strokeWidth?: number | string;
  "aria-hidden"?: boolean | "true" | "false";
  "aria-label"?: string;
};
export type Icon = ComponentType<IconProps>;

/** Hairline by default; the heavier strokes the app asks for become regular or bold. */
export function weightFor(strokeWidth?: number | string): IconWeight {
  const w = Number(strokeWidth);
  if (!Number.isFinite(w) || w < 2.25) return "light";
  return w < 3.5 ? "regular" : "bold";
}

type Glyph = ComponentType<{
  size?: number | string;
  weight?: IconWeight;
  className?: string;
} & SVGAttributes<SVGSVGElement>>;

/**
 * An app icon: size and color follow the surrounding text unless told
 * otherwise. Decorative unless it gets an aria-label: then screen readers
 * skip it (an explicit aria-hidden still wins).
 */
const icon = (Glyph: Glyph, name: string): Icon => {
  const Wrapped: Icon = ({ strokeWidth, size = 24, ...rest }) => (
    <Glyph
      size={size}
      weight={weightFor(strokeWidth)}
      aria-hidden={rest["aria-label"] ? undefined : true}
      {...rest}
    />
  );
  Wrapped.displayName = name;
  return Wrapped;
};

export const AlertTriangle = icon(PWarning, "AlertTriangle");
export const ArrowDownLeft = icon(PArrowDownLeft, "ArrowDownLeft");
export const ArrowDownRight = icon(PArrowDownRight, "ArrowDownRight");
export const ArrowLeft = icon(PArrowLeft, "ArrowLeft");
export const ArrowLeftRight = icon(PArrowsLeftRight, "ArrowLeftRight");
export const ArrowRight = icon(PArrowRight, "ArrowRight");
export const ArrowUpDown = icon(PArrowsDownUp, "ArrowUpDown");
export const ArrowUpRight = icon(PArrowUpRight, "ArrowUpRight");
export const Banknote = icon(PMoney, "Banknote");
export const BarChart3 = icon(PChartBar, "BarChart3");
export const Bell = icon(PBell, "Bell");
export const BellOff = icon(PBellSlash, "BellOff");
export const BellRing = icon(PBellRinging, "BellRing");
export const BookOpen = icon(PBookOpen, "BookOpen");
export const Bookmark = icon(PBookmarkSimple, "Bookmark");
export const Calculator = icon(PCalculator, "Calculator");
export const CalendarCheck = icon(PCalendarCheck, "CalendarCheck");
export const CalendarCheck2 = icon(PCalendarCheck, "CalendarCheck2");
export const CalendarClock = icon(PCalendarDots, "CalendarClock");
export const CalendarDays = icon(PCalendarBlank, "CalendarDays");
export const CalendarPlus = icon(PCalendarPlus, "CalendarPlus");
export const Camera = icon(PCamera, "Camera");
export const Car = icon(PCar, "Car");
export const ChartNoAxesCombined = icon(PChartLineUp, "ChartNoAxesCombined");
export const Check = icon(PCheck, "Check");
export const CheckCircle2 = icon(PCheckCircle, "CheckCircle2");
export const ChevronDown = icon(PCaretDown, "ChevronDown");
export const ChevronLeft = icon(PCaretLeft, "ChevronLeft");
export const ChevronRight = icon(PCaretRight, "ChevronRight");
export const ChevronUp = icon(PCaretUp, "ChevronUp");
export const CircleHelp = icon(PQuestion, "CircleHelp");
export const Copy = icon(PCopy, "Copy");
export const CreditCard = icon(PCreditCard, "CreditCard");
export const Download = icon(PDownloadSimple, "Download");
export const Ellipsis = icon(PDotsThree, "Ellipsis");
export const Euro = icon(PCurrencyEur, "Euro");
export const ExternalLink = icon(PArrowSquareOut, "ExternalLink");
export const Eye = icon(PEye, "Eye");
export const EyeOff = icon(PEyeSlash, "EyeOff");
export const FileSpreadsheet = icon(PFileXls, "FileSpreadsheet");
export const Filter = icon(PFunnelSimple, "Filter");
export const Fingerprint = icon(PFingerprint, "Fingerprint");
export const Hash = icon(PHash, "Hash");
export const Heart = icon(PHeart, "Heart");
export const HeartHandshake = icon(PHandHeart, "HeartHandshake");
export const House = icon(PHouse, "House");
export const Image = icon(PImage, "Image");
export const Info = icon(PInfo, "Info");
export const KeyRound = icon(PKey, "KeyRound");
export const Landmark = icon(PBank, "Landmark");
export const LayoutDashboard = icon(PSquaresFour, "LayoutDashboard");
export const Link2Off = icon(PLinkBreak, "Link2Off");
export const LoaderCircle = icon(PCircleNotch, "LoaderCircle");
export const Lock = icon(PLock, "Lock");
export const LockKeyhole = icon(PLockKey, "LockKeyhole");
export const LogIn = icon(PSignIn, "LogIn");
export const LogOut = icon(PSignOut, "LogOut");
export const Mail = icon(PEnvelopeSimple, "Mail");
export const Menu = icon(PList, "Menu");
export const Mic = icon(PMicrophone, "Mic");
export const Moon = icon(PMoon, "Moon");
export const PackageCheck = icon(PSealCheck, "PackageCheck");
export const Paperclip = icon(PPaperclip, "Paperclip");
export const PartyPopper = icon(PConfetti, "PartyPopper");
export const Pencil = icon(PPencilSimple, "Pencil");
export const Percent = icon(PPercent, "Percent");
export const PiggyBank = icon(PPiggyBank, "PiggyBank");
export const Plus = icon(PPlus, "Plus");
export const QrCode = icon(PQrCode, "QrCode");
export const Receipt = icon(PReceipt, "Receipt");
export const RefreshCw = icon(PArrowsClockwise, "RefreshCw");
export const Repeat = icon(PRepeat, "Repeat");
export const Repeat2 = icon(PRepeatOnce, "Repeat2");
export const RotateCcw = icon(PArrowCounterClockwise, "RotateCcw");
export const Scale = icon(PScales, "Scale");
export const Search = icon(PMagnifyingGlass, "Search");
export const Send = icon(PPaperPlaneTilt, "Send");
export const Settings = icon(PGear, "Settings");
export const ShieldCheck = icon(PShieldCheck, "ShieldCheck");
export const ShoppingBag = icon(PShoppingBag, "ShoppingBag");
export const SlidersHorizontal = icon(PSlidersHorizontal, "SlidersHorizontal");
export const Smartphone = icon(PDeviceMobile, "Smartphone");
export const Sparkles = icon(PSparkle, "Sparkles");
export const StickyNote = icon(PNote, "StickyNote");
export const Sun = icon(PSun, "Sun");
export const SunMoon = icon(PCircleHalf, "SunMoon");
export const Tags = icon(PTag, "Tags");
export const Target = icon(PTarget, "Target");
export const Trash2 = icon(PTrash, "Trash2");
export const TrendingDown = icon(PTrendDown, "TrendingDown");
export const TrendingUp = icon(PTrendUp, "TrendingUp");
export const TriangleAlert = icon(PWarning, "TriangleAlert");
export const Trophy = icon(PTrophy, "Trophy");
export const Tv = icon(PTelevision, "Tv");
export const Upload = icon(PUploadSimple, "Upload");
export const UserMinus = icon(PUserMinus, "UserMinus");
export const UserPlus = icon(PUserPlus, "UserPlus");
export const Users = icon(PUsers, "Users");
export const Utensils = icon(PForkKnife, "Utensils");
export const Wallet = icon(PWallet, "Wallet");
export const X = icon(PX, "X");
export const Zap = icon(PLightning, "Zap");
