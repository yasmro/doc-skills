#!/usr/bin/env node
// AWS 公式のアイコン（AWS Architecture Icons）のうち、構成図でよく使うものだけを取り出し、shared/scripts/aws-icons.mjs に書き出す。
// aws.mjs（AWS の構成図を描く）は、このファイルからアイコンを読む。アイコンの色と形は変えない（AWS の決まり）。
//
// 使い方（リポジトリの直下で）:
//   1. https://aws.amazon.com/architecture/icons/ の「アイコンパッケージ」（zip）を取り寄せて、空のフォルダに展開する
//   2. node scripts/import-aws-icons.mjs <展開したフォルダ> <パッケージの日付（例: 01302026）>
//   3. npm run build で、各スキルに写す
// 使うアイコンを足すときは、下の ICONS に「短い名前: パッケージの中の場所」を足して、もう一度実行する。
//
// 取り出すときに、アイコンの中身をそのまま使う。外すのは、XML の宣言・<title>・<desc> と、どこからも指されていない id だけ。
// 切り抜き（clipPath）のように url(#…) で指される id は、ページの中のほかの id と重ならないよう、アイコンの名前を前に付ける。
// 図の中にそのまま貼るので、<script>・on…= の属性・外を指す href・画像・CSS があれば、取り出さずに止める
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [dir, version] = process.argv.slice(2);
if (!dir || !version) {
  console.error('使い方: node scripts/import-aws-icons.mjs <展開したフォルダ> <パッケージの日付（例: 01302026）>');
  process.exit(2);
}

const svc = (cat, name) => `Architecture-Service-Icons_${version}/Arch_${cat}/48/Arch_${name}_48.svg`;
const res = (cat, name) => `Resource-Icons_${version}/Res_${cat}/Res_${name}_48.svg`;
const general = name => ({
  light: `Resource-Icons_${version}/Res_General-Icons/Res_48_Light/Res_${name}_48_Light.svg`,
  dark: `Resource-Icons_${version}/Res_General-Icons/Res_48_Dark/Res_${name}_48_Dark.svg`,
});
const group = name => `Architecture-Group-Icons_${version}/${name}_32.svg`;
// AWS Cloud のロゴは、濃紺の四角（明るい背景用）と白い四角（暗い背景用）がある
const groupPair = name => ({ light: group(name), dark: `Architecture-Group-Icons_${version}/${name}_32_Dark.svg` });

// 短い名前 → パッケージの中の場所。general・groupPair は、明るい配色と暗い配色で別のアイコンを使う
const ICONS = {
  // 計算
  lambda: svc('Compute', 'AWS-Lambda'),
  ec2: svc('Compute', 'Amazon-EC2'),
  batch: svc('Compute', 'AWS-Batch'),
  apprunner: svc('Compute', 'AWS-App-Runner'),
  beanstalk: svc('Compute', 'AWS-Elastic-Beanstalk'),
  lightsail: svc('Compute', 'Amazon-Lightsail'),
  ecs: svc('Containers', 'Amazon-Elastic-Container-Service'),
  fargate: svc('Containers', 'AWS-Fargate'),
  eks: svc('Containers', 'Amazon-Elastic-Kubernetes-Service'),
  ecr: svc('Containers', 'Amazon-Elastic-Container-Registry'),
  // 保存
  s3: svc('Storage', 'Amazon-Simple-Storage-Service'),
  efs: svc('Storage', 'Amazon-EFS'),
  backup: svc('Storage', 'AWS-Backup'),
  // データベース
  dynamodb: svc('Databases', 'Amazon-DynamoDB'),
  rds: svc('Databases', 'Amazon-RDS'),
  aurora: svc('Databases', 'Amazon-Aurora'),
  elasticache: svc('Databases', 'Amazon-ElastiCache'),
  memorydb: svc('Databases', 'Amazon-MemoryDB'),
  documentdb: svc('Databases', 'Amazon-DocumentDB'),
  neptune: svc('Databases', 'Amazon-Neptune'),
  timestream: svc('Databases', 'Amazon-Timestream'),
  dms: svc('Databases', 'AWS-Database-Migration-Service'),
  // つなぐ
  sqs: svc('Application-Integration', 'Amazon-Simple-Queue-Service'),
  sns: svc('Application-Integration', 'Amazon-Simple-Notification-Service'),
  eventbridge: svc('Application-Integration', 'Amazon-EventBridge'),
  scheduler: res('Application-Integration', 'Amazon-EventBridge_Scheduler'),
  stepfunctions: svc('Application-Integration', 'AWS-Step-Functions'),
  appsync: svc('Application-Integration', 'AWS-AppSync'),
  mq: svc('Application-Integration', 'Amazon-MQ'),
  // 送る（メール・SMS・コンタクトセンター）
  ses: svc('Business-Applications', 'Amazon-Simple-Email-Service'),
  endusermessaging: svc('Business-Applications', 'AWS-End-User-Messaging'),
  pinpoint: svc('Business-Applications', 'Amazon-Pinpoint'),
  connect: svc('Business-Applications', 'Amazon-Connect'),
  // ネットワーク
  apigateway: svc('Networking-Content-Delivery', 'Amazon-API-Gateway'),
  cloudfront: svc('Networking-Content-Delivery', 'Amazon-CloudFront'),
  route53: svc('Networking-Content-Delivery', 'Amazon-Route-53'),
  elb: svc('Networking-Content-Delivery', 'Elastic-Load-Balancing'),
  alb: res('Networking-Content-Delivery', 'Elastic-Load-Balancing_Application-Load-Balancer'),
  nlb: res('Networking-Content-Delivery', 'Elastic-Load-Balancing_Network-Load-Balancer'),
  lattice: svc('Networking-Content-Delivery', 'Amazon-VPC-Lattice'),
  'vpc-icon': svc('Networking-Content-Delivery', 'Amazon-Virtual-Private-Cloud'),
  endpoint: res('Networking-Content-Delivery', 'Amazon-VPC_Endpoints'),
  natgateway: res('Networking-Content-Delivery', 'Amazon-VPC_NAT-Gateway'),
  igw: res('Networking-Content-Delivery', 'Amazon-VPC_Internet-Gateway'),
  peering: res('Networking-Content-Delivery', 'Amazon-VPC_Peering-Connection'),
  vpngateway: res('Networking-Content-Delivery', 'Amazon-VPC_VPN-Gateway'),
  transitgateway: svc('Networking-Content-Delivery', 'AWS-Transit-Gateway'),
  directconnect: svc('Networking-Content-Delivery', 'AWS-Direct-Connect'),
  globalaccelerator: svc('Networking-Content-Delivery', 'AWS-Global-Accelerator'),
  cloudmap: svc('Networking-Content-Delivery', 'AWS-Cloud-Map'),
  // セキュリティ
  cognito: svc('Security-Identity', 'Amazon-Cognito'),
  iam: svc('Security-Identity', 'AWS-Identity-and-Access-Management'),
  identitycenter: svc('Security-Identity', 'AWS-IAM-Identity-Center'),
  secretsmanager: svc('Security-Identity', 'AWS-Secrets-Manager'),
  kms: svc('Security-Identity', 'AWS-Key-Management-Service'),
  waf: svc('Security-Identity', 'AWS-WAF'),
  shield: svc('Security-Identity', 'AWS-Shield'),
  acm: svc('Security-Identity', 'AWS-Certificate-Manager'),
  guardduty: svc('Security-Identity', 'Amazon-GuardDuty'),
  securityhub: svc('Security-Identity', 'AWS-Security-Hub'),
  // 運用
  cloudwatch: svc('Management-Tools', 'Amazon-CloudWatch'),
  cloudtrail: svc('Management-Tools', 'AWS-CloudTrail'),
  systemsmanager: svc('Management-Tools', 'AWS-Systems-Manager'),
  cloudformation: svc('Management-Tools', 'AWS-CloudFormation'),
  config: svc('Management-Tools', 'AWS-Config'),
  appconfig: svc('Management-Tools', 'AWS-AppConfig'),
  organizations: svc('Management-Tools', 'AWS-Organizations'),
  grafana: svc('Management-Tools', 'Amazon-Managed-Grafana'),
  prometheus: svc('Management-Tools', 'Amazon-Managed-Service-for-Prometheus'),
  xray: svc('Developer-Tools', 'AWS-X-Ray'),
  // 分析
  athena: svc('Analytics', 'Amazon-Athena'),
  glue: svc('Analytics', 'AWS-Glue'),
  kinesis: svc('Analytics', 'Amazon-Kinesis-Data-Streams'),
  firehose: svc('Analytics', 'Amazon-Data-Firehose'),
  msk: svc('Analytics', 'Amazon-Managed-Streaming-for-Apache-Kafka'),
  emr: svc('Analytics', 'Amazon-EMR'),
  redshift: svc('Analytics', 'Amazon-Redshift'),
  opensearch: svc('Analytics', 'Amazon-OpenSearch-Service'),
  // AI
  bedrock: svc('Artificial-Intelligence', 'Amazon-Bedrock'),
  sagemaker: svc('Artificial-Intelligence', 'Amazon-SageMaker-AI'),
  q: svc('Artificial-Intelligence', 'Amazon-Q'),
  textract: svc('Artificial-Intelligence', 'Amazon-Textract'),
  comprehend: svc('Artificial-Intelligence', 'Amazon-Comprehend'),
  rekognition: svc('Artificial-Intelligence', 'Amazon-Rekognition'),
  translate: svc('Artificial-Intelligence', 'Amazon-Translate'),
  transcribe: svc('Artificial-Intelligence', 'Amazon-Transcribe'),
  polly: svc('Artificial-Intelligence', 'Amazon-Polly'),
  lex: svc('Artificial-Intelligence', 'Amazon-Lex'),
  // 開発・移行
  codepipeline: svc('Developer-Tools', 'AWS-CodePipeline'),
  codebuild: svc('Developer-Tools', 'AWS-CodeBuild'),
  codedeploy: svc('Developer-Tools', 'AWS-CodeDeploy'),
  amplify: svc('Front-End-Web-Mobile', 'AWS-Amplify'),
  datasync: svc('Migration-Modernization', 'AWS-DataSync'),
  transfer: svc('Migration-Modernization', 'AWS-Transfer-Family'),
  // AWS の外のもの（明るい配色と暗い配色で別のアイコン）
  user: general('User'),
  users: general('Users'),
  client: general('Client'),
  mobile: general('Mobile-client'),
  internet: general('Internet'),
  app: general('Generic-Application'),
  server: general('Server'),
  servers: general('Servers'),
  database: general('Database'),
  email: general('Email'),
  chat: general('Chat'),
  alert: general('Alert'),
  document: general('Document'),
  office: general('Office-building'),
  git: general('Git-Repository'),
  // まとまり（グループ）の名前の左に付けるアイコン
  'group-cloud': groupPair('AWS-Cloud-logo'),
  'group-account': group('AWS-Account'),
  'group-region': group('Region'),
  'group-vpc': group('Virtual-private-cloud-VPC'),
  'group-private-subnet': group('Private-subnet'),
  'group-public-subnet': group('Public-subnet'),
  'group-datacenter': group('Corporate-data-center'),
  'group-asg': group('Auto-Scaling-group'),
};

function load(name, rel) {
  const path = join(dir, rel);
  if (!existsSync(path)) {
    console.error(`アイコンが見つからない: ${rel}（パッケージの版で名前が変わった可能性がある。ICONS の場所を直す）`);
    process.exit(1);
  }
  const src = readFileSync(path, 'utf8');
  if (/<script|\son\w+\s*=|(?:xlink:)?href\s*=\s*"(?!#)|<(?:image|foreignObject|style)\b/i.test(src)) {
    console.error(`アイコンに、図に貼れないもの（スクリプト・外を指すリンク・画像・CSS）がある: ${rel}`);
    process.exit(1);
  }
  const viewBox = src.match(/<svg\b[^>]*\sviewBox="([^"]+)"/)?.[1];
  let inner = src
    .replace(/^[\s\S]*?<svg\b[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/<desc>[\s\S]*?<\/desc>/g, '')
    .replace(/\s*\n\s*/g, '')
    .trim();
  // url(#…) と href="#…" で指される id だけを残し、アイコンの名前を前に付ける。ほかの id は消す
  const used = new Set([...inner.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(m => m[1] ?? m[2]));
  let n = 0;
  const renamed = new Map();
  for (const id of used) renamed.set(id, `aws-${name}-${++n}`);
  inner = inner.replace(/\s+id="([^"]*)"/g, (m, id) => (renamed.has(id) ? ` id="${renamed.get(id)}"` : ''));
  inner = inner.replace(/url\(#([^)]+)\)/g, (m, id) => `url(#${renamed.get(id)})`).replace(/href="#([^"]+)"/g, (m, id) => `href="#${renamed.get(id)}"`);
  if (!viewBox || !inner) {
    console.error(`アイコンを読めなかった: ${rel}`);
    process.exit(1);
  }
  return { viewBox, inner };
}

// アイコンの名前（--list で出す）。ファイルの名前から作る（例: Arch_AWS-Lambda_48.svg → AWS Lambda）
const titleOf = rel => basename(rel, '.svg').replace(/^(Arch|Res)_/, '').replace(/_(48|32)(_(Light|Dark))?$/, '').replace(/_/g, ' / ').replace(/-/g, ' ');

const out = {};
for (const [name, rel] of Object.entries(ICONS)) {
  out[name] = typeof rel === 'string'
    ? { title: titleOf(rel), ...load(name, rel) }
    : { title: titleOf(rel.light), light: load(`${name}-light`, rel.light), dark: load(`${name}-dark`, rel.dark) };
}

const body = `// AWS 公式のアイコン（AWS Architecture Icons、パッケージの日付 ${version}）から、構成図でよく使うものだけを取り出したもの。
// 取り出し元: https://aws.amazon.com/architecture/icons/ （AWS は、このアイコンを使ってアーキテクチャ図を作ることを認めている）
// アイコンの色と形は変えない。足すときは scripts/import-aws-icons.mjs の ICONS に足して、もう一度取り出す（このファイルは手で直さない）
// 形: { 短い名前: { title, viewBox, inner } }。AWS の外のもの（user など）と AWS Cloud のロゴは { title, light: { viewBox, inner }, dark: … }
// （明るい配色と暗い配色で使い分ける）
export const AWS_ICONS_VERSION = '${version}';
export const AWS_ICONS = ${JSON.stringify(out, null, 0).replace(/\},"/g, '},\n  "')};
`;
writeFileSync(join(root, 'shared/scripts/aws-icons.mjs'), body);
console.log(`shared/scripts/aws-icons.mjs に ${Object.keys(out).length} 個のアイコンを書き出した（${(body.length / 1024).toFixed(0)}KB）`);
