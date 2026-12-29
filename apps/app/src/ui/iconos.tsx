// Iconos de Phosphor, importados uno a uno (el paquete entero pesa demasiado).
// El nombre se guarda en la base (categorías) y se resuelve aquí. Regla: un icono no se
// repite en la misma pantalla para cosas distintas (docs/sistema-de-diseno.md).
import type { Tinte } from '@koontar/tokens';
import type { IconProps, Icon as PhosphorIcon } from 'phosphor-react-native';

import { BasketIcon } from 'phosphor-react-native/src/icons/Basket';
import { ShoppingCartIcon } from 'phosphor-react-native/src/icons/ShoppingCart';
import { BusIcon } from 'phosphor-react-native/src/icons/Bus';
import { GasPumpIcon } from 'phosphor-react-native/src/icons/GasPump';
import { HouseIcon } from 'phosphor-react-native/src/icons/House';
import { LightningIcon } from 'phosphor-react-native/src/icons/Lightning';
import { DropIcon } from 'phosphor-react-native/src/icons/Drop';
import { WifiHighIcon } from 'phosphor-react-native/src/icons/WifiHigh';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { GraduationCapIcon } from 'phosphor-react-native/src/icons/GraduationCap';
import { FirstAidIcon } from 'phosphor-react-native/src/icons/FirstAid';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { PlayCircleIcon } from 'phosphor-react-native/src/icons/PlayCircle';
import { ForkKnifeIcon } from 'phosphor-react-native/src/icons/ForkKnife';
import { TShirtIcon } from 'phosphor-react-native/src/icons/TShirt';
import { CouchIcon } from 'phosphor-react-native/src/icons/Couch';
import { HandHeartIcon } from 'phosphor-react-native/src/icons/HandHeart';
import { GiftIcon } from 'phosphor-react-native/src/icons/Gift';
import { ReceiptIcon } from 'phosphor-react-native/src/icons/Receipt';
import { PawPrintIcon } from 'phosphor-react-native/src/icons/PawPrint';
import { DotsThreeCircleIcon } from 'phosphor-react-native/src/icons/DotsThreeCircle';
import { PercentIcon } from 'phosphor-react-native/src/icons/Percent';
import { QuestionIcon } from 'phosphor-react-native/src/icons/Question';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { GlobeHemisphereWestIcon } from 'phosphor-react-native/src/icons/GlobeHemisphereWest';
import { ConfettiIcon } from 'phosphor-react-native/src/icons/Confetti';
import { ChartLineUpIcon } from 'phosphor-react-native/src/icons/ChartLineUp';
import { PlusCircleIcon } from 'phosphor-react-native/src/icons/PlusCircle';
import { TagIcon } from 'phosphor-react-native/src/icons/Tag';
import { TargetIcon } from 'phosphor-react-native/src/icons/Target';
import { WalletIcon } from 'phosphor-react-native/src/icons/Wallet';
import { BankIcon } from 'phosphor-react-native/src/icons/Bank';
import { CreditCardIcon } from 'phosphor-react-native/src/icons/CreditCard';
import { CoinsIcon } from 'phosphor-react-native/src/icons/Coins';
import { PiggyBankIcon } from 'phosphor-react-native/src/icons/PiggyBank';
import { HandCoinsIcon } from 'phosphor-react-native/src/icons/HandCoins';
import { MoneyIcon } from 'phosphor-react-native/src/icons/Money';
import { VaultIcon } from 'phosphor-react-native/src/icons/Vault';
import { BuildingsIcon } from 'phosphor-react-native/src/icons/Buildings';
import { CarIcon } from 'phosphor-react-native/src/icons/Car';
import { UsersThreeIcon } from 'phosphor-react-native/src/icons/UsersThree';
import { AirplaneIcon } from 'phosphor-react-native/src/icons/Airplane';
import { LaptopIcon } from 'phosphor-react-native/src/icons/Laptop';
import { BookOpenIcon } from 'phosphor-react-native/src/icons/BookOpen';
import { CoffeeIcon } from 'phosphor-react-native/src/icons/Coffee';
import { PillIcon } from 'phosphor-react-native/src/icons/Pill';
import { PlantIcon } from 'phosphor-react-native/src/icons/Plant';
import { HammerIcon } from 'phosphor-react-native/src/icons/Hammer';
import { TrophyIcon } from 'phosphor-react-native/src/icons/Trophy';
import { RocketIcon } from 'phosphor-react-native/src/icons/Rocket';
import { LeafIcon } from 'phosphor-react-native/src/icons/Leaf';
import { HandshakeIcon } from 'phosphor-react-native/src/icons/Handshake';
import { CurrencyDollarIcon } from 'phosphor-react-native/src/icons/CurrencyDollar';
import { HourglassMediumIcon } from 'phosphor-react-native/src/icons/HourglassMedium';
import { CalendarDotsIcon } from 'phosphor-react-native/src/icons/CalendarDots';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { GearSixIcon } from 'phosphor-react-native/src/icons/GearSix';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { ArrowsLeftRightIcon } from 'phosphor-react-native/src/icons/ArrowsLeftRight';
import { ArrowDownIcon } from 'phosphor-react-native/src/icons/ArrowDown';
import { ArrowUpIcon } from 'phosphor-react-native/src/icons/ArrowUp';
import { ArrowRightIcon } from 'phosphor-react-native/src/icons/ArrowRight';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { EyeIcon } from 'phosphor-react-native/src/icons/Eye';
import { EyeSlashIcon } from 'phosphor-react-native/src/icons/EyeSlash';
import { LockIcon } from 'phosphor-react-native/src/icons/Lock';
import { FingerprintIcon } from 'phosphor-react-native/src/icons/Fingerprint';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { ExportIcon } from 'phosphor-react-native/src/icons/Export';
import { DownloadSimpleIcon } from 'phosphor-react-native/src/icons/DownloadSimple';
import { UploadSimpleIcon } from 'phosphor-react-native/src/icons/UploadSimple';
import { FunnelSimpleIcon } from 'phosphor-react-native/src/icons/FunnelSimple';
import { RepeatIcon } from 'phosphor-react-native/src/icons/Repeat';
import { ChartPieIcon } from 'phosphor-react-native/src/icons/ChartPie';
import { ChartBarIcon } from 'phosphor-react-native/src/icons/ChartBar';
import { TrendUpIcon } from 'phosphor-react-native/src/icons/TrendUp';
import { TrendDownIcon } from 'phosphor-react-native/src/icons/TrendDown';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { WifiSlashIcon } from 'phosphor-react-native/src/icons/WifiSlash';
import { ArrowCounterClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowCounterClockwise';
import { SunIcon } from 'phosphor-react-native/src/icons/Sun';
import { MoonIcon } from 'phosphor-react-native/src/icons/Moon';
import { MonitorIcon } from 'phosphor-react-native/src/icons/Monitor';
import { TextAaIcon } from 'phosphor-react-native/src/icons/TextAa';
import { EnvelopeIcon } from 'phosphor-react-native/src/icons/Envelope';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { ListBulletsIcon } from 'phosphor-react-native/src/icons/ListBullets';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { ChartDonutIcon } from 'phosphor-react-native/src/icons/ChartDonut';
import { CalculatorIcon } from 'phosphor-react-native/src/icons/Calculator';
import { FlagIcon } from 'phosphor-react-native/src/icons/Flag';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { DotsThreeIcon } from 'phosphor-react-native/src/icons/DotsThree';
import { PaperclipIcon } from 'phosphor-react-native/src/icons/Paperclip';
import { NoteIcon } from 'phosphor-react-native/src/icons/Note';
import { HashIcon } from 'phosphor-react-native/src/icons/Hash';
import { ArchiveIcon } from 'phosphor-react-native/src/icons/Archive';
import { StarIcon } from 'phosphor-react-native/src/icons/Star';
import { SlidersIcon } from 'phosphor-react-native/src/icons/Sliders';
import { LifebuoyIcon } from 'phosphor-react-native/src/icons/Lifebuoy';
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText';
import { ArrowSquareOutIcon } from 'phosphor-react-native/src/icons/ArrowSquareOut';
import { CopyIcon } from 'phosphor-react-native/src/icons/Copy';
import { SealCheckIcon } from 'phosphor-react-native/src/icons/SealCheck';
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle';
import { GaugeIcon } from 'phosphor-react-native/src/icons/Gauge';
import { SquaresFourIcon } from 'phosphor-react-native/src/icons/SquaresFour';
import { SidebarIcon } from 'phosphor-react-native/src/icons/Sidebar';
import { CameraIcon } from 'phosphor-react-native/src/icons/Camera';
import { MicrophoneIcon } from 'phosphor-react-native/src/icons/Microphone';
import { ClipboardTextIcon } from 'phosphor-react-native/src/icons/ClipboardText';
import { LightbulbIcon } from 'phosphor-react-native/src/icons/Lightbulb';
import { NotePencilIcon } from 'phosphor-react-native/src/icons/NotePencil';
import { StopIcon } from 'phosphor-react-native/src/icons/Stop';

const MAPA = {
  camera: CameraIcon,
  microphone: MicrophoneIcon,
  clipboard: ClipboardTextIcon,
  lightbulb: LightbulbIcon,
  'note-pencil': NotePencilIcon,
  stop: StopIcon,
  basket: BasketIcon,
  'shopping-cart': ShoppingCartIcon,
  bus: BusIcon,
  'gas-pump': GasPumpIcon,
  house: HouseIcon,
  lightning: LightningIcon,
  drop: DropIcon,
  'wifi-high': WifiHighIcon,
  'device-mobile': DeviceMobileIcon,
  'graduation-cap': GraduationCapIcon,
  'first-aid': FirstAidIcon,
  'shield-check': ShieldCheckIcon,
  'play-circle': PlayCircleIcon,
  'fork-knife': ForkKnifeIcon,
  't-shirt': TShirtIcon,
  couch: CouchIcon,
  'hand-heart': HandHeartIcon,
  gift: GiftIcon,
  receipt: ReceiptIcon,
  'paw-print': PawPrintIcon,
  'dots-three-circle': DotsThreeCircleIcon,
  percent: PercentIcon,
  question: QuestionIcon,
  briefcase: BriefcaseIcon,
  storefront: StorefrontIcon,
  'globe-hemisphere-west': GlobeHemisphereWestIcon,
  confetti: ConfettiIcon,
  'chart-line-up': ChartLineUpIcon,
  'plus-circle': PlusCircleIcon,
  tag: TagIcon,
  target: TargetIcon,
  wallet: WalletIcon,
  bank: BankIcon,
  'credit-card': CreditCardIcon,
  coins: CoinsIcon,
  'piggy-bank': PiggyBankIcon,
  'hand-coins': HandCoinsIcon,
  money: MoneyIcon,
  vault: VaultIcon,
  buildings: BuildingsIcon,
  car: CarIcon,
  'users-three': UsersThreeIcon,
  airplane: AirplaneIcon,
  laptop: LaptopIcon,
  'book-open': BookOpenIcon,
  coffee: CoffeeIcon,
  pill: PillIcon,
  plant: PlantIcon,
  hammer: HammerIcon,
  trophy: TrophyIcon,
  rocket: RocketIcon,
  leaf: LeafIcon,
  handshake: HandshakeIcon,
  'currency-dollar': CurrencyDollarIcon,
  hourglass: HourglassMediumIcon,
  calendar: CalendarDotsIcon,
  bell: BellIcon,
  gear: GearSixIcon,
  search: MagnifyingGlassIcon,
  transfer: ArrowsLeftRightIcon,
  'arrow-down': ArrowDownIcon,
  'arrow-up': ArrowUpIcon,
  'arrow-right': ArrowRightIcon,
  plus: PlusIcon,
  x: XIcon,
  check: CheckIcon,
  'caret-right': CaretRightIcon,
  'caret-left': CaretLeftIcon,
  'caret-down': CaretDownIcon,
  trash: TrashIcon,
  pencil: PencilSimpleIcon,
  eye: EyeIcon,
  'eye-slash': EyeSlashIcon,
  lock: LockIcon,
  fingerprint: FingerprintIcon,
  'sign-out': SignOutIcon,
  export: ExportIcon,
  download: DownloadSimpleIcon,
  upload: UploadSimpleIcon,
  funnel: FunnelSimpleIcon,
  repeat: RepeatIcon,
  'chart-pie': ChartPieIcon,
  'chart-bar': ChartBarIcon,
  'trend-up': TrendUpIcon,
  'trend-down': TrendDownIcon,
  warning: WarningIcon,
  'warning-circle': WarningCircleIcon,
  info: InfoIcon,
  'check-circle': CheckCircleIcon,
  'wifi-slash': WifiSlashIcon,
  undo: ArrowCounterClockwiseIcon,
  sun: SunIcon,
  moon: MoonIcon,
  monitor: MonitorIcon,
  'text-aa': TextAaIcon,
  envelope: EnvelopeIcon,
  key: KeyIcon,
  list: ListBulletsIcon,
  scales: ScalesIcon,
  'chart-donut': ChartDonutIcon,
  calculator: CalculatorIcon,
  flag: FlagIcon,
  clock: ClockIcon,
  'dots-three': DotsThreeIcon,
  paperclip: PaperclipIcon,
  note: NoteIcon,
  hash: HashIcon,
  archive: ArchiveIcon,
  star: StarIcon,
  sliders: SlidersIcon,
  lifebuoy: LifebuoyIcon,
  'file-text': FileTextIcon,
  handshake2: HandshakeIcon,
  external: ArrowSquareOutIcon,
  copy: CopyIcon,
  'seal-check': SealCheckIcon,
  'user-circle': UserCircleIcon,
  gauge: GaugeIcon,
  squares: SquaresFourIcon,
  sidebar: SidebarIcon,
} satisfies Record<string, PhosphorIcon>;

export type NombreIcono = keyof typeof MAPA;
export const NOMBRES_ICONO = Object.keys(MAPA) as NombreIcono[];

export function esIcono(n: string): n is NombreIcono {
  return n in MAPA;
}

export function Icono({
  nombre,
  tamano = 22,
  color,
  peso = 'regular',
  ...resto
}: {
  nombre: NombreIcono | string;
  tamano?: number;
  color: string;
  peso?: IconProps['weight'];
} & Omit<IconProps, 'size' | 'color' | 'weight'>) {
  const C = esIcono(nombre) ? MAPA[nombre] : MAPA.tag;
  return <C size={tamano} color={color} weight={peso} {...resto} />;
}

const TINTES: Partial<Record<NombreIcono, Tinte>> = {
  basket: 'verde',
  'shopping-cart': 'verde',
  'fork-knife': 'naranja',
  coffee: 'naranja',
  bus: 'azul',
  car: 'azul',
  'gas-pump': 'azul',
  airplane: 'azul',
  'shield-check': 'azul',
  house: 'violeta',
  couch: 'violeta',
  hammer: 'violeta',
  't-shirt': 'violeta',
  rocket: 'violeta',
  'graduation-cap': 'violeta',
  'book-open': 'violeta',
  lightning: 'ambar',
  confetti: 'ambar',
  trophy: 'ambar',
  receipt: 'ambar',
  drop: 'cian',
  'wifi-high': 'cian',
  'device-mobile': 'cian',
  laptop: 'cian',
  'globe-hemisphere-west': 'cian',
  'first-aid': 'rosa',
  pill: 'rosa',
  'hand-heart': 'rosa',
  gift: 'rosa',
  'play-circle': 'rosa',
  'paw-print': 'naranja',
  plant: 'verde',
  leaf: 'verde',
  briefcase: 'verde',
  storefront: 'verde',
  'chart-line-up': 'verde',
  'piggy-bank': 'verde',
  target: 'azul',
};

/** El color de la familia de una categoría, por su icono. Sin familia, va en gris. */
export function tinteDe(nombre: string): Tinte | undefined {
  return TINTES[nombre as NombreIcono];
}

/** Iconos que se pueden elegir para una categoría o una meta. */
export const ICONOS_CATEGORIA: NombreIcono[] = [
  'basket',
  'shopping-cart',
  'bus',
  'gas-pump',
  'car',
  'house',
  'lightning',
  'drop',
  'wifi-high',
  'device-mobile',
  'graduation-cap',
  'book-open',
  'first-aid',
  'pill',
  'shield-check',
  'play-circle',
  'fork-knife',
  'coffee',
  't-shirt',
  'couch',
  'hammer',
  'plant',
  'hand-heart',
  'gift',
  'receipt',
  'paw-print',
  'airplane',
  'laptop',
  'briefcase',
  'storefront',
  'globe-hemisphere-west',
  'confetti',
  'chart-line-up',
  'piggy-bank',
  'target',
  'trophy',
  'rocket',
  'leaf',
  'handshake',
  'percent',
  'tag',
  'dots-three-circle',
];
