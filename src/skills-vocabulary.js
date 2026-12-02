/**
 * Canonical IT skill vocabulary for the Vietnamese software market.
 *
 * Each entry has a canonical display name plus surface aliases found in CVs and
 * job descriptions. Matching is done in `text.js`; this module owns only data.
 *
 * `caseSensitiveAliases` marks surface forms whose lowercase version is an
 * ordinary word ("Go" is a verb), so only the capitalised form counts.
 */

/** @typedef {{ name: string, aliases: string[], caseSensitiveAliases?: string[], group: SkillGroup }} SkillEntry */
/** @typedef {'language'|'frontend'|'backend'|'database'|'cloud'|'data'|'qa'|'practice'|'language-skill'} SkillGroup */

export const SKILL_GROUPS = ['language', 'frontend', 'backend', 'database', 'cloud', 'data', 'qa', 'practice', 'language-skill']

/** @type {SkillEntry[]} */
export const SKILLS = [
  // Programming languages
  { name: 'JavaScript', group: 'language', aliases: ['javascript', 'java script', 'js', 'ecmascript'] },
  { name: 'TypeScript', group: 'language', aliases: ['typescript', 'type script', 'ts'] },
  { name: 'Java', group: 'language', aliases: ['java'] },
  { name: 'Python', group: 'language', aliases: ['python'] },
  { name: 'C#', group: 'language', aliases: ['c#', 'csharp', 'c sharp'] },
  { name: 'C++', group: 'language', aliases: ['c++', 'cpp'] },
  { name: 'Go', group: 'language', aliases: ['golang', 'go lang', 'Go'], caseSensitiveAliases: ['Go'] },
  { name: 'Rust', group: 'language', aliases: ['rust', 'rustlang'] },
  { name: 'Kotlin', group: 'language', aliases: ['kotlin'] },
  { name: 'Swift', group: 'language', aliases: ['swift'] },
  { name: 'Dart', group: 'language', aliases: ['dart'] },
  { name: 'PHP', group: 'language', aliases: ['php'] },
  { name: 'Ruby', group: 'language', aliases: ['ruby'] },
  { name: 'Scala', group: 'language', aliases: ['scala'] },
  { name: 'SQL', group: 'language', aliases: ['sql'] },
  { name: 'HTML', group: 'language', aliases: ['html', 'html5'] },
  { name: 'CSS', group: 'language', aliases: ['css', 'css3', 'scss', 'sass'] },
  { name: 'Bash/Shell', group: 'language', aliases: ['bash', 'shell script', 'shell scripting'] },

  // Frontend
  { name: 'React', group: 'frontend', aliases: ['react', 'reactjs', 'react.js'] },
  { name: 'Next.js', group: 'frontend', aliases: ['next.js', 'nextjs', 'next js'] },
  { name: 'Vue', group: 'frontend', aliases: ['vue', 'vuejs', 'vue.js'] },
  { name: 'Angular', group: 'frontend', aliases: ['angular', 'angularjs', 'angular.js'] },
  { name: 'Svelte', group: 'frontend', aliases: ['svelte', 'sveltekit'] },
  { name: 'Tailwind CSS', group: 'frontend', aliases: ['tailwind', 'tailwindcss'] },
  { name: 'Redux', group: 'frontend', aliases: ['redux', 'redux toolkit'] },
  { name: 'React Native', group: 'frontend', aliases: ['react native'] },
  { name: 'Flutter', group: 'frontend', aliases: ['flutter'] },
  { name: 'SwiftUI', group: 'frontend', aliases: ['swiftui'] },
  { name: 'Jetpack Compose', group: 'frontend', aliases: ['jetpack compose'] },

  // Backend
  { name: 'Node.js', group: 'backend', aliases: ['node.js', 'nodejs', 'node js', 'node'] },
  { name: 'NestJS', group: 'backend', aliases: ['nestjs', 'nest.js', 'nest js'] },
  { name: 'Express', group: 'backend', aliases: ['express', 'expressjs', 'express.js'] },
  { name: 'Spring Boot', group: 'backend', aliases: ['spring boot', 'springboot'] },
  { name: 'Spring Framework', group: 'backend', aliases: ['spring framework', 'spring mvc'] },
  { name: '.NET', group: 'backend', aliases: ['.net', 'dotnet', 'dot net'] },
  { name: 'ASP.NET', group: 'backend', aliases: ['asp.net', 'aspnet'] },
  { name: 'Django', group: 'backend', aliases: ['django'] },
  { name: 'Flask', group: 'backend', aliases: ['flask'] },
  { name: 'FastAPI', group: 'backend', aliases: ['fastapi', 'fast api'] },
  { name: 'Laravel', group: 'backend', aliases: ['laravel'] },
  { name: 'Ruby on Rails', group: 'backend', aliases: ['ruby on rails', 'rails'] },
  { name: 'REST API', group: 'backend', aliases: ['rest api', 'restful', 'rest'] },
  { name: 'GraphQL', group: 'backend', aliases: ['graphql'] },
  { name: 'gRPC', group: 'backend', aliases: ['grpc'] },
  { name: 'Microservices', group: 'backend', aliases: ['microservice', 'microservices', 'vi dịch vụ'] },
  { name: 'Message Queue', group: 'backend', aliases: ['message queue', 'rabbitmq', 'sqs'] },

  // Databases
  { name: 'PostgreSQL', group: 'database', aliases: ['postgresql', 'postgres'] },
  { name: 'MySQL', group: 'database', aliases: ['mysql', 'mariadb'] },
  { name: 'MongoDB', group: 'database', aliases: ['mongodb', 'mongo'] },
  { name: 'Redis', group: 'database', aliases: ['redis'] },
  { name: 'SQL Server', group: 'database', aliases: ['sql server', 'mssql'] },
  { name: 'Oracle', group: 'database', aliases: ['oracle'] },
  { name: 'Elasticsearch', group: 'database', aliases: ['elasticsearch', 'elastic search'] },
  { name: 'DynamoDB', group: 'database', aliases: ['dynamodb'] },
  { name: 'Cassandra', group: 'database', aliases: ['cassandra'] },

  // Cloud and DevOps
  { name: 'AWS', group: 'cloud', aliases: ['aws', 'amazon web services'] },
  { name: 'Azure', group: 'cloud', aliases: ['azure'] },
  { name: 'GCP', group: 'cloud', aliases: ['gcp', 'google cloud'] },
  { name: 'Docker', group: 'cloud', aliases: ['docker'] },
  { name: 'Kubernetes', group: 'cloud', aliases: ['kubernetes', 'k8s'] },
  { name: 'Terraform', group: 'cloud', aliases: ['terraform'] },
  { name: 'CI/CD', group: 'cloud', aliases: ['ci/cd', 'cicd', 'ci cd', 'continuous integration'] },
  { name: 'Jenkins', group: 'cloud', aliases: ['jenkins'] },
  { name: 'GitHub Actions', group: 'cloud', aliases: ['github actions'] },
  { name: 'GitLab CI', group: 'cloud', aliases: ['gitlab ci', 'gitlab-ci'] },
  { name: 'Linux', group: 'cloud', aliases: ['linux', 'ubuntu', 'centos'] },
  { name: 'Nginx', group: 'cloud', aliases: ['nginx'] },
  { name: 'Ansible', group: 'cloud', aliases: ['ansible'] },
  { name: 'Prometheus', group: 'cloud', aliases: ['prometheus'] },
  { name: 'Grafana', group: 'cloud', aliases: ['grafana'] },
  { name: 'Serverless', group: 'cloud', aliases: ['serverless', 'lambda function', 'aws lambda'] },

  // Data and AI
  { name: 'Machine Learning', group: 'data', aliases: ['machine learning', 'học máy', 'ml model'] },
  { name: 'Deep Learning', group: 'data', aliases: ['deep learning', 'học sâu'] },
  { name: 'TensorFlow', group: 'data', aliases: ['tensorflow'] },
  { name: 'PyTorch', group: 'data', aliases: ['pytorch'] },
  { name: 'Pandas', group: 'data', aliases: ['pandas'] },
  { name: 'NumPy', group: 'data', aliases: ['numpy'] },
  { name: 'Spark', group: 'data', aliases: ['spark', 'pyspark'] },
  { name: 'Airflow', group: 'data', aliases: ['airflow'] },
  { name: 'Kafka', group: 'data', aliases: ['kafka'] },
  { name: 'LLM', group: 'data', aliases: ['llm', 'large language model', 'mô hình ngôn ngữ lớn'] },
  { name: 'RAG', group: 'data', aliases: ['rag', 'retrieval augmented generation'] },
  { name: 'NLP', group: 'data', aliases: ['nlp', 'natural language processing', 'xử lý ngôn ngữ tự nhiên'] },
  { name: 'Computer Vision', group: 'data', aliases: ['computer vision', 'thị giác máy tính'] },
  { name: 'ETL', group: 'data', aliases: ['etl', 'elt pipeline'] },
  { name: 'Power BI', group: 'data', aliases: ['power bi', 'powerbi'] },
  { name: 'Tableau', group: 'data', aliases: ['tableau'] },

  // QA
  { name: 'Selenium', group: 'qa', aliases: ['selenium'] },
  { name: 'Cypress', group: 'qa', aliases: ['cypress'] },
  { name: 'Playwright', group: 'qa', aliases: ['playwright'] },
  { name: 'Jest', group: 'qa', aliases: ['jest'] },
  { name: 'JUnit', group: 'qa', aliases: ['junit'] },
  { name: 'Postman', group: 'qa', aliases: ['postman'] },
  { name: 'Automation Testing', group: 'qa', aliases: ['automation testing', 'automation test', 'kiểm thử tự động'] },
  { name: 'Manual Testing', group: 'qa', aliases: ['manual testing', 'manual test', 'kiểm thử thủ công'] },
  { name: 'API Testing', group: 'qa', aliases: ['api testing', 'kiểm thử api'] },

  // Engineering practice
  { name: 'Git', group: 'practice', aliases: ['git'] },
  { name: 'GitHub', group: 'practice', aliases: ['github'] },
  { name: 'GitLab', group: 'practice', aliases: ['gitlab'] },
  { name: 'Jira', group: 'practice', aliases: ['jira'] },
  { name: 'Agile/Scrum', group: 'practice', aliases: ['agile', 'scrum'] },
  { name: 'OOP', group: 'practice', aliases: ['oop', 'object-oriented', 'object oriented', 'hướng đối tượng'] },
  { name: 'SOLID', group: 'practice', aliases: ['solid principles', 'solid'] },
  { name: 'Design Patterns', group: 'practice', aliases: ['design pattern', 'design patterns'] },
  { name: 'Clean Architecture', group: 'practice', aliases: ['clean architecture'] },
  { name: 'Unit Testing', group: 'practice', aliases: ['unit test', 'unit testing', 'kiểm thử đơn vị'] },
  { name: 'System Design', group: 'practice', aliases: ['system design', 'thiết kế hệ thống'] },

  // Languages and soft skills that JDs state as requirements
  { name: 'English', group: 'language-skill', aliases: ['english', 'tiếng anh', 'toeic', 'ielts'] },
  { name: 'Japanese', group: 'language-skill', aliases: ['japanese', 'tiếng nhật', 'jlpt'] },
  { name: 'Korean', group: 'language-skill', aliases: ['korean', 'tiếng hàn', 'topik'] },
  { name: 'Chinese', group: 'language-skill', aliases: ['chinese', 'tiếng trung', 'hsk'] },
]

/**
 * Role families used to compare a CV's target roles with a job title.
 * @type {{ id: string, label: string, aliases: string[] }[]}
 */
export const ROLE_FAMILIES = [
  { id: 'backend', label: 'Backend', aliases: ['backend', 'back-end', 'back end', 'server side', 'server-side', 'java developer', 'node developer', 'php developer', 'python developer', 'golang developer', '.net developer', 'c# developer'] },
  { id: 'frontend', label: 'Frontend', aliases: ['frontend', 'front-end', 'front end', 'react developer', 'vue developer', 'angular developer', 'ui developer', 'web developer'] },
  { id: 'fullstack', label: 'Fullstack', aliases: ['fullstack', 'full-stack', 'full stack'] },
  { id: 'mobile', label: 'Mobile', aliases: ['mobile', 'ios developer', 'android developer', 'flutter developer', 'react native developer'] },
  { id: 'devops', label: 'DevOps', aliases: ['devops', 'sre', 'platform engineer', 'cloud engineer', 'infrastructure engineer', 'system administrator'] },
  { id: 'data', label: 'Data', aliases: ['data engineer', 'data analyst', 'data scientist', 'bi developer', 'analytics engineer', 'etl developer', 'big data'] },
  { id: 'ai', label: 'AI/ML', aliases: ['ai engineer', 'machine learning engineer', 'ml engineer', 'ai developer', 'genai', 'llm engineer', 'ai scientist'] },
  { id: 'qa', label: 'QA/QC', aliases: ['qa engineer', 'qc engineer', 'tester', 'test engineer', 'automation test', 'manual test', 'qa/qc'] },
  { id: 'ba', label: 'Business Analyst', aliases: ['business analyst', 'product owner', 'ba ', 'po '] },
  { id: 'pm', label: 'Project/Product Manager', aliases: ['project manager', 'product manager', 'scrum master', 'delivery manager', 'program manager'] },
  { id: 'architect', label: 'Architect', aliases: ['solution architect', 'architect', 'technical lead', 'tech lead'] },
  { id: 'security', label: 'Security', aliases: ['security engineer', 'pentest', 'soc analyst', 'information security'] },
  { id: 'embedded', label: 'Embedded', aliases: ['embedded', 'firmware', 'iot engineer'] },
]

/** Seniority ladder, low to high. `unknown` never appears here. */
export const SENIORITY_LEVELS = ['intern', 'fresher', 'junior', 'mid', 'senior', 'lead']

/** Vietnamese and English seniority markers, checked from the top of the ladder down. */
export const SENIORITY_MARKERS = {
  lead: ['tech lead', 'team lead', 'trưởng nhóm', 'trưởng phòng', 'lead engineer', 'engineering manager', 'head of engineering', 'principal'],
  senior: ['senior', 'cao cấp', 'chuyên gia'],
  mid: ['middle', 'mid-level', 'mid level', 'mid developer'],
  junior: ['junior', 'sơ cấp'],
  fresher: ['fresher'],
  intern: ['intern', 'thực tập', 'thực tập sinh'],
}

/** Vietnamese city markers used for location fit. */
export const CITY_MARKERS = [
  { id: 'hanoi', label: 'Hà Nội', aliases: ['hà nội', 'ha noi', 'hanoi', 'hn'] },
  { id: 'hcm', label: 'Hồ Chí Minh', aliases: ['hồ chí minh', 'ho chi minh', 'hcm', 'hcmc', 'sài gòn', 'saigon', 'tp.hcm', 'tphcm'] },
  { id: 'danang', label: 'Đà Nẵng', aliases: ['đà nẵng', 'da nang', 'danang'] },
  { id: 'hue', label: 'Huế', aliases: ['huế', 'hue'] },
  { id: 'cantho', label: 'Cần Thơ', aliases: ['cần thơ', 'can tho'] },
  { id: 'haiphong', label: 'Hải Phòng', aliases: ['hải phòng', 'hai phong'] },
  { id: 'remote', label: 'Remote', aliases: ['remote', 'từ xa', 'làm việc từ xa', 'work from home', 'wfh'] },
]

/** Job boards used to favour and to recognise Vietnamese postings. */
export const TRUSTED_JOB_DOMAINS = [
  'topcv.vn', 'itviec.com', 'vietnamworks.com', 'careerjet.vn', 'jobsgo.vn',
  'timviec365.vn', 'glints.com', 'linkedin.com', 'jobstreet.com', 'indeed.com',
  'careerbuilder.vn', 'vieclam24h.vn', 'topdev.vn', 'monster.com.vn',
  'remoteok.com', 'remotive.com', 'wellfound.com',
]
