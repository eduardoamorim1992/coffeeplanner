/**
 * Ícones e cores que a pessoa escolhe para cada link (tela Links).
 * No banco fica só a chave ("truck", "azul"). Chave desconhecida volta para a
 * inicial do site, então dá para tirar ou trocar ícones sem quebrar links salvos.
 */
import type { LucideIcon } from "lucide-react";
import {
  Award,
  Banknote,
  BarChart3,
  BookOpen,
  Bookmark,
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  Clock,
  Cloud,
  Code2,
  CreditCard,
  Database,
  DollarSign,
  Droplets,
  Factory,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  FolderOpen,
  Fuel,
  Gauge,
  Globe,
  GraduationCap,
  Handshake,
  HardHat,
  Headphones,
  Landmark,
  LineChart,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Monitor,
  Package,
  Phone,
  PieChart,
  Presentation,
  Receipt,
  Scale,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Sprout,
  Star,
  Store,
  Target,
  Tractor,
  Truck,
  UserCheck,
  Users,
  Video,
  Wallet,
  Warehouse,
  Wheat,
  Wrench,
} from "lucide-react";

export type LinkIconOption = { key: string; label: string; Icon: LucideIcon };
export type LinkIconGroup = { group: string; icons: LinkIconOption[] };

/** Ícone e cor escolhidos (null = automático: inicial e cor do site). */
export type LinkVisual = { icone: string | null; cor: string | null };

export const LINK_ICON_GROUPS: LinkIconGroup[] = [
  {
    group: "Geral",
    icons: [
      { key: "globe", label: "Site", Icon: Globe },
      { key: "star", label: "Favorito", Icon: Star },
      { key: "bookmark", label: "Marcador", Icon: Bookmark },
      { key: "target", label: "Metas", Icon: Target },
      { key: "clock", label: "Ponto e horários", Icon: Clock },
    ],
  },
  {
    group: "Empresa",
    icons: [
      { key: "briefcase", label: "Trabalho", Icon: Briefcase },
      { key: "building", label: "Empresa", Icon: Building2 },
      { key: "factory", label: "Indústria", Icon: Factory },
      { key: "landmark", label: "Banco e governo", Icon: Landmark },
      { key: "store", label: "Loja", Icon: Store },
      { key: "handshake", label: "Clientes e parceiros", Icon: Handshake },
    ],
  },
  {
    group: "Documentos",
    icons: [
      { key: "file-text", label: "Documento", Icon: FileText },
      { key: "folder", label: "Pasta", Icon: FolderOpen },
      { key: "sheet", label: "Planilha", Icon: FileSpreadsheet },
      { key: "clipboard", label: "Checklist", Icon: ClipboardList },
      { key: "book", label: "Manual", Icon: BookOpen },
      { key: "presentation", label: "Apresentação", Icon: Presentation },
    ],
  },
  {
    group: "Comunicação",
    icons: [
      { key: "mail", label: "E-mail", Icon: Mail },
      { key: "chat", label: "Chat", Icon: MessageSquare },
      { key: "phone", label: "Telefone", Icon: Phone },
      { key: "video", label: "Reunião", Icon: Video },
      { key: "calendar", label: "Agenda", Icon: CalendarDays },
      { key: "megaphone", label: "Comunicados", Icon: Megaphone },
    ],
  },
  {
    group: "Indicadores",
    icons: [
      { key: "bar-chart", label: "Relatórios", Icon: BarChart3 },
      { key: "pie-chart", label: "Indicadores", Icon: PieChart },
      { key: "line-chart", label: "Evolução", Icon: LineChart },
      { key: "gauge", label: "Painel", Icon: Gauge },
      { key: "database", label: "Banco de dados", Icon: Database },
    ],
  },
  {
    group: "Operação",
    icons: [
      { key: "truck", label: "Logística", Icon: Truck },
      { key: "package", label: "Pedidos", Icon: Package },
      { key: "warehouse", label: "Estoque", Icon: Warehouse },
      { key: "cart", label: "Compras", Icon: ShoppingCart },
      { key: "wrench", label: "Manutenção", Icon: Wrench },
      { key: "hard-hat", label: "Segurança do trabalho", Icon: HardHat },
      { key: "settings", label: "Configurações", Icon: Settings },
    ],
  },
  {
    group: "Finanças",
    icons: [
      { key: "dollar", label: "Financeiro", Icon: DollarSign },
      { key: "wallet", label: "Pagamentos", Icon: Wallet },
      { key: "receipt", label: "Notas fiscais", Icon: Receipt },
      { key: "card", label: "Cartão", Icon: CreditCard },
      { key: "calculator", label: "Contabilidade", Icon: Calculator },
      { key: "banknote", label: "Caixa", Icon: Banknote },
    ],
  },
  {
    group: "Pessoas",
    icons: [
      { key: "users", label: "Equipe", Icon: Users },
      { key: "user-check", label: "RH", Icon: UserCheck },
      { key: "headphones", label: "Suporte", Icon: Headphones },
      { key: "graduation", label: "Treinamento", Icon: GraduationCap },
      { key: "award", label: "Reconhecimento", Icon: Award },
    ],
  },
  {
    group: "Tecnologia",
    icons: [
      { key: "monitor", label: "Sistema", Icon: Monitor },
      { key: "server", label: "Servidor", Icon: Server },
      { key: "cloud", label: "Nuvem", Icon: Cloud },
      { key: "shield", label: "Segurança", Icon: Shield },
      { key: "lock", label: "Acessos e senhas", Icon: Lock },
      { key: "code", label: "Desenvolvimento", Icon: Code2 },
    ],
  },
  {
    group: "Campo",
    icons: [
      { key: "sprout", label: "Plantio", Icon: Sprout },
      { key: "tractor", label: "Máquinas", Icon: Tractor },
      { key: "wheat", label: "Safra", Icon: Wheat },
      { key: "fuel", label: "Combustível", Icon: Fuel },
      { key: "droplets", label: "Irrigação", Icon: Droplets },
      { key: "scale", label: "Balança", Icon: Scale },
      { key: "flask", label: "Laboratório", Icon: FlaskConical },
      { key: "map-pin", label: "Localização", Icon: MapPin },
    ],
  },
];

/** Cores com bom contraste para o ícone branco. */
export const LINK_COLORS = [
  { key: "azul", label: "Azul", hex: "#2563eb" },
  { key: "ciano", label: "Ciano", hex: "#0891b2" },
  { key: "verde", label: "Verde", hex: "#16a34a" },
  { key: "esmeralda", label: "Esmeralda", hex: "#059669" },
  { key: "ambar", label: "Âmbar", hex: "#d97706" },
  { key: "laranja", label: "Laranja", hex: "#ea580c" },
  { key: "vermelho", label: "Vermelho", hex: "#dc2626" },
  { key: "rosa", label: "Rosa", hex: "#db2777" },
  { key: "violeta", label: "Violeta", hex: "#7c3aed" },
  { key: "indigo", label: "Índigo", hex: "#4f46e5" },
  { key: "grafite", label: "Grafite", hex: "#475569" },
] as const;

const ICON_BY_KEY = new Map(LINK_ICON_GROUPS.flatMap((g) => g.icons.map((i) => [i.key, i] as const)));
const COLOR_BY_KEY = new Map<string, string>(LINK_COLORS.map((c) => [c.key, c.hex]));

export function linkIconOption(key: string | null | undefined): LinkIconOption | null {
  return (key && ICON_BY_KEY.get(key)) || null;
}

export function linkColorHex(key: string | null | undefined): string | null {
  return (key && COLOR_BY_KEY.get(key)) || null;
}

/** Só chaves conhecidas vão para o banco; o resto vira automático. */
export function cleanLinkVisual(v: Partial<LinkVisual> | null | undefined): LinkVisual {
  return {
    icone: linkIconOption(v?.icone) ? (v?.icone as string) : null,
    cor: linkColorHex(v?.cor) ? (v?.cor as string) : null,
  };
}

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Filtra os ícones pelo nome ou pelo grupo ("logística", "finan"…). */
export function searchLinkIcons(term: string): LinkIconGroup[] {
  const t = semAcento(term.trim());
  if (!t) return LINK_ICON_GROUPS;
  return LINK_ICON_GROUPS.map((g) =>
    semAcento(g.group).includes(t) ? g : { ...g, icons: g.icons.filter((i) => semAcento(i.label).includes(t)) }
  ).filter((g) => g.icons.length > 0);
}
