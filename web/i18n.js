// Translation order: English, Japanese, Spanish, French, Korean, Traditional Chinese.
const translations = {
  清除已完成: [
    "Clear completed",
    "完了履歴を消去",
    "Borrar completadas",
    "Effacer les tâches terminées",
    "완료 기록 삭제",
    "清除已完成",
  ],
  显示更多: [
    "Show more",
    "さらに表示",
    "Mostrar más",
    "Afficher plus",
    "더 보기",
    "顯示更多",
  ],
  已取消: [
    "Cancelled",
    "キャンセル済み",
    "Cancelada",
    "Annulé",
    "취소됨",
    "已取消",
  ],
  已跳过同名项: [
    "Skipped existing items",
    "同名項目をスキップ",
    "Elementos existentes omitidos",
    "Éléments existants ignorés",
    "동일 이름 항목 건너뜀",
    "已略過同名項目",
  ],
  "覆盖同名文件（默认跳过）": [
    "Overwrite existing files (default: skip)",
    "同名ファイルを上書き（既定はスキップ）",
    "Sobrescribir archivos existentes (por defecto: omitir)",
    "Écraser les fichiers existants (ignorés par défaut)",
    "같은 이름 파일 덮어쓰기 (기본: 건너뛰기)",
    "覆寫同名檔案（預設略過）",
  ],
  "请在另一栏打开目标目录。": [
    "Open the destination folder in the other pane.",
    "反対側で宛先フォルダーを開いてください。",
    "Abre el destino en el otro panel.",
    "Ouvrez la destination dans l’autre volet.",
    "반대쪽에서 대상 폴더를 여세요.",
    "請在另一欄開啟目標資料夾。",
  ],
  "复制 {0} 项到 {1}？": [
    "Copy {0} items to {1}?",
    "{0} 件を {1} にコピーしますか？",
    "¿Copiar {0} elementos a {1}?",
    "Copier {0} éléments vers {1} ?",
    "{0}개 항목을 {1}(으)로 복사할까요?",
    "複製 {0} 個項目到 {1}？",
  ],
  存储配置已移除: [
    "Storage configuration removed",
    "ストレージ設定が削除されました",
    "Configuración eliminada",
    "Configuration supprimée",
    "저장소 설정이 삭제됨",
    "儲存空間設定已移除",
  ],
  文件或目录不存在: [
    "File or folder not found",
    "ファイルまたはフォルダーが見つかりません",
    "Archivo o carpeta no encontrado",
    "Fichier ou dossier introuvable",
    "파일 또는 폴더가 없습니다",
    "檔案或資料夾不存在",
  ],
  请检查存储授权或访问权限: [
    "Check credentials or access permissions",
    "認証とアクセス権を確認してください",
    "Verifica las credenciales o permisos",
    "Vérifiez les identifiants et les droits d’accès",
    "인증 또는 접근 권한을 확인하세요",
    "請檢查授權或存取權限",
  ],
  "休眠暂停 · 等待原存储": [
    "Rest paused · waiting for original storage",
    "休止中 · 元のストレージを待機",
    "En pausa · esperando el almacenamiento original",
    "En pause · en attente du stockage d’origine",
    "대기 모드로 일시 정지 · 기존 저장소 대기 중",
    "休眠暫停 · 等待原儲存空間",
  ],
  "复制到…": [
    "Copy to…",
    "コピー先…",
    "Copiar a…",
    "Copier vers…",
    "복사 위치…",
    "複製到…",
  ],
  "移动到…": [
    "Move to…",
    "移動先…",
    "Mover a…",
    "Déplacer vers…",
    "이동 위치…",
    "移動到…",
  ],
  "移动到{0}": [
    "Move to {0}",
    "{0}へ移動",
    "Mover a {0}",
    "Déplacer vers {0}",
    "{0}(으)로 이동",
    "移動到{0}",
  ],
  操作时输入目标目录: [
    "Enter the destination when prompted",
    "操作時に宛先を入力",
    "Introduce el destino al iniciar la operación",
    "Saisissez la destination au lancement",
    "작업할 때 대상 폴더를 입력하세요",
    "執行操作時輸入目標資料夾",
  ],
  "将 {0} 项移动到 {1}？目标中同名文件可能被覆盖。": [
    "Move {0} items to {1}? Existing files may be overwritten.",
    "{0} 件を {1} に移動しますか？同名ファイルは上書きされる場合があります。",
    "¿Mover {0} elementos a {1}? Se podrían sobrescribir archivos con el mismo nombre.",
    "Déplacer {0} éléments vers {1} ? Les fichiers du même nom peuvent être écrasés.",
    "{0}개 항목을 {1}(으)로 이동할까요? 이름이 같은 파일을 덮어쓸 수 있습니다.",
    "將 {0} 個項目移動到 {1}？可能會覆寫目標中同名的檔案。",
  ],
  "无法读取媒体或设备不支持此格式。": [
    "Media unavailable or unsupported by this device.",
    "メディアを読み込めないか、この端末では再生できません。",
    "No se puede leer el archivo o el dispositivo no admite el formato.",
    "Lecture impossible ou format incompatible avec cet appareil.",
    "미디어를 읽을 수 없거나 기기에서 지원하지 않는 형식입니다.",
    "無法讀取媒體，或此裝置不支援這個格式。",
  ],
  更多操作: [
    "More actions",
    "その他の操作",
    "Más acciones",
    "Autres actions",
    "더 보기",
    "更多操作",
  ],
  确定: ["Confirm", "確定", "Confirmar", "Confirmer", "확인", "確定"],
  "十字键移动 · △ 文件操作 · × 确认 · ○ 返回": [
    "D-pad · △ file actions · × select · ○ back",
    "方向キーで移動 · △ 操作 · × 決定 · ○ 戻る",
    "Cruceta: navegar · △ acciones · × aceptar · ○ volver",
    "Croix directionnelle : naviguer · △ actions · × valider · ○ retour",
    "방향키 이동 · △ 파일 작업 · × 확인 · ○ 뒤로",
    "方向鍵移動 · △ 檔案操作 · × 確定 · ○ 返回",
  ],
  传输任务: [
    "Transfers",
    "転送タスク",
    "Transferencias",
    "Transferts",
    "전송 작업",
    "傳輸工作",
  ],
  下载: [
    "Download",
    "ダウンロード",
    "Descarga",
    "Téléchargement",
    "다운로드",
    "下載",
  ],
  移动: ["Move", "移動", "Mover", "Déplacer", "이동", "移動"],
  复制: ["Copy", "コピー", "Copiar", "Copier", "복사", "複製"],
  "已加入 {0} 个传输任务。": [
    "Queued {0} transfers.",
    "{0} 件の転送を登録しました。",
    "{0} transferencias en cola.",
    "{0} transferts en attente.",
    "전송 작업 {0}개를 대기열에 추가했습니다.",
    "已將 {0} 個傳輸工作加入佇列。",
  ],
  暂无传输任务: [
    "No transfers yet",
    "転送タスクはありません",
    "No hay transferencias",
    "Aucun transfert",
    "전송 작업이 없습니다",
    "目前沒有傳輸工作",
  ],
  等待存储确认: [
    "Waiting for storage confirmation",
    "保存先の確認待ち",
    "Esperando confirmación del almacenamiento",
    "En attente de confirmation du stockage",
    "저장소 확인 대기 중",
    "等待儲存空間確認",
  ],
  目标本地目录: [
    "Destination folder on this device",
    "本体の移動先フォルダー",
    "Carpeta local de destino",
    "Dossier local de destination",
    "대상 로컬 폴더",
    "本機目標資料夾",
  ],
  请输入绝对路径: [
    "Enter an absolute path",
    "絶対パスを入力してください",
    "Introduce una ruta absoluta",
    "Saisissez un chemin absolu",
    "절대 경로를 입력하세요",
    "請輸入絕對路徑",
  ],
  访问范围: [
    "Network access",
    "アクセス範囲",
    "Acceso",
    "Accès",
    "접근 범위",
    "存取範圍",
  ],
  仅本机: [
    "This device only",
    "この端末のみ",
    "Solo este dispositivo",
    "Cet appareil uniquement",
    "이 기기만",
    "僅限本機",
  ],
  局域网: [
    "Local network",
    "ローカルネットワーク",
    "Red local",
    "Réseau local",
    "로컬 네트워크",
    "區域網路",
  ],
  删除存储: [
    "Remove storage",
    "ストレージを削除",
    "Eliminar almacenamiento",
    "Supprimer le stockage",
    "저장소 삭제",
    "移除儲存空間",
  ],
  "移除存储「{0}」的连接配置？远程文件会保留。": [
    "Remove the connection settings for {0}? Remote files will be kept.",
    "「{0}」の接続設定を削除しますか？リモートのファイルは保持されます。",
    "¿Quitar la conexión a «{0}»? Se conservarán los archivos remotos.",
    "Supprimer la connexion à « {0} » ? Les fichiers distants seront conservés.",
    "‘{0}’ 연결 설정을 삭제할까요? 원격 파일은 유지됩니다.",
    "移除「{0}」的連線設定？遠端檔案會保留。",
  ],
  搜索存储类型: [
    "Search storage types",
    "ストレージの種類を検索",
    "Buscar tipo de almacenamiento",
    "Rechercher un type de stockage",
    "저장소 유형 검색",
    "搜尋儲存空間類型",
  ],
  没有匹配的类型: [
    "No matching storage types",
    "一致する種類がありません",
    "Ningún tipo coincide",
    "Aucun type correspondant",
    "일치하는 유형이 없습니다",
    "沒有符合的類型",
  ],
  开始配置: [
    "Start setup",
    "設定を開始",
    "Iniciar configuración",
    "Commencer la configuration",
    "설정 시작",
    "開始設定",
  ],
  "填写配置名称后，选择「开始配置」在此逐项填写。": [
    "Enter a configuration name, then select Start setup to answer the questions here.",
    "設定名を入力し、「設定を開始」を選ぶと、この画面で項目を入力できます。",
    "Introduce un nombre y selecciona «Iniciar configuración» para continuar.",
    "Saisissez un nom, puis sélectionnez « Commencer la configuration ».",
    "설정 이름을 입력하고 ‘설정 시작’을 선택하세요.",
    "輸入設定名稱後，選擇「開始設定」以逐項填寫。",
  ],
  管理存储: [
    "Manage storage",
    "ストレージ管理",
    "Gestionar almacenamiento",
    "Gérer les stockages",
    "저장소 관리",
    "管理儲存空間",
  ],
  可视化: [
    "Visual editor",
    "フォーム",
    "Formulario",
    "Formulaire",
    "양식",
    "表單",
  ],
  保存配置: [
    "Save configuration",
    "設定を保存",
    "Guardar configuración",
    "Enregistrer la configuration",
    "설정 저장",
    "儲存設定",
  ],
  "粘贴完整配置，或在末尾追加存储。配置可能包含密码和令牌。": [
    "Paste a whole configuration or append storage sections. It may contain passwords and tokens.",
    "設定を貼り付けるか、末尾にストレージを追加してください。パスワードやトークンが含まれる場合があります。",
    "Pega la configuración completa o añade un almacenamiento al final. Puede contener contraseñas y tokens.",
    "Collez la configuration complète ou ajoutez un stockage à la fin. Elle peut contenir des mots de passe et des jetons.",
    "전체 설정을 붙여넣거나 끝에 저장소를 추가하세요. 암호와 토큰이 포함될 수 있습니다.",
    "貼上完整設定，或在結尾新增儲存空間。設定可能包含密碼和權杖。",
  ],
  "替换整个配置？新增：{0}；移除：{1}": [
    "Replace the entire configuration? Added: {0}. Removed: {1}.",
    "設定全体を置き換えますか？ 追加：{0}、削除：{1}",
    "¿Reemplazar toda la configuración? Se añade: {0}. Se elimina: {1}.",
    "Remplacer toute la configuration ? Ajouts : {0}. Suppressions : {1}.",
    "전체 설정을 교체할까요? 추가: {0}. 삭제: {1}.",
    "取代整份設定？新增：{0}；移除：{1}",
  ],
  构建版本: [
    "Build version",
    "ビルドバージョン",
    "Versión de compilación",
    "Version de compilation",
    "빌드 버전",
    "建置版本",
  ],
  主屏幕图标: [
    "Home screen icon",
    "ホーム画面アイコン",
    "Icono de inicio",
    "Icône d’accueil",
    "홈 화면 아이콘",
    "主畫面圖示",
  ],
  安装或更新图标: [
    "Install or update icon",
    "アイコンをインストール・更新",
    "Instalar o actualizar icono",
    "Installer ou mettre à jour l’icône",
    "아이콘 설치 또는 업데이트",
    "安裝或更新圖示",
  ],
  卸载图标: [
    "Uninstall icon",
    "アイコンをアンインストール",
    "Desinstalar icono",
    "Désinstaller l’icône",
    "아이콘 제거",
    "解除安裝圖示",
  ],
  "仅 PS5 支持图标管理": [
    "Icon management is available on PS5 only.",
    "アイコン管理は PS5 で利用できます。",
    "La gestión de iconos requiere una PS5",
    "La gestion des icônes nécessite une PS5",
    "아이콘 관리는 PS5에서 지원됩니다",
    "僅 PS5 支援圖示管理",
  ],
  图标已安装或更新: [
    "Icon installed or updated.",
    "アイコンをインストール・更新しました。",
    "Icono instalado o actualizado",
    "Icône installée ou mise à jour",
    "아이콘을 설치하거나 업데이트했습니다",
    "已安裝或更新圖示",
  ],
  图标已卸载: [
    "Icon uninstalled.",
    "アイコンをアンインストールしました。",
    "Icono desinstalado",
    "Icône désinstallée",
    "아이콘을 제거했습니다",
    "已解除安裝圖示",
  ],
  "卸载 ps5-rclone 主屏幕图标？": [
    "Uninstall the ps5-rclone home screen icon?",
    "ps5-rclone のホーム画面アイコンをアンインストールしますか？",
    "¿Desinstalar el icono de inicio de ps5-rclone?",
    "Désinstaller l’icône d’accueil de ps5-rclone ?",
    "홈 화면에서 ps5-rclone 아이콘을 제거할까요?",
    "從主畫面移除 ps5-rclone 圖示？",
  ],
  保存监听地址: [
    "Save listen address",
    "待受アドレスを保存",
    "Guardar dirección de escucha",
    "Enregistrer l’adresse d’écoute",
    "수신 주소 저장",
    "儲存監聽位址",
  ],
  "已保存，重启后生效": [
    "Saved. Restart to apply.",
    "保存しました。再起動後に適用されます。",
    "Guardado. Se aplicará al reiniciar.",
    "Enregistré. Prendra effet au redémarrage.",
    "저장했습니다. 다시 시작하면 적용됩니다",
    "已儲存，重新啟動後生效",
  ],
  重试: ["Retry", "再試行", "Reintentar", "Réessayer", "재시도", "重試"],
  已重新排队: [
    "Requeued",
    "再登録済み",
    "De nuevo en cola",
    "Remis en file d’attente",
    "대기열에 다시 추가됨",
    "已重新加入佇列",
  ],
  继续: ["Continue", "続ける", "Continuar", "Continuer", "계속", "繼續"],
  "按 rclone 提示逐步配置。关闭窗口后可在本次页面中继续。": [
    "Follow the rclone configuration steps. Reopen this dialog to continue during this session.",
    "rclone の質問に従って設定します。このページを開いている間はダイアログを開き直して続行できます。",
    "Sigue los pasos de rclone. Puedes cerrar esta ventana y continuar en esta página.",
    "Suivez les étapes de rclone. Vous pouvez fermer cette fenêtre et reprendre sur cette page.",
    "rclone 안내에 따라 설정하세요. 창을 닫아도 이 페이지에서 이어서 설정할 수 있습니다.",
    "依照 rclone 的提示逐步設定。關閉視窗後可在本頁繼續。",
  ],
  跟随系统: [
    "System default",
    "システムに従う",
    "Según el sistema",
    "Selon le système",
    "시스템 설정 사용",
    "依系統設定",
  ],
  名称: ["Name", "名前", "Nombre", "Nom", "이름", "名稱"],
  大小: ["Size", "サイズ", "Tamaño", "Taille", "크기", "大小"],
  "十字键移动 · × 确认 · ○ 返回": [
    "D-pad to navigate · × confirm · ○ back",
    "方向キーで移動 · × 決定 · ○ 戻る",
    "Cruceta: navegar · × aceptar · ○ volver",
    "Croix directionnelle : naviguer · × valider · ○ retour",
    "방향키 이동 · × 확인 · ○ 뒤로",
    "方向鍵移動 · × 確定 · ○ 返回",
  ],
  显示尺寸: [
    "Display size",
    "表示サイズ",
    "Tamaño de pantalla",
    "Taille d’affichage",
    "화면 크기",
    "顯示大小",
  ],
  标准: ["Standard", "標準", "Estándar", "Standard", "표준", "標準"],
  电视大字: [
    "TV large text",
    "テレビ用大文字",
    "Texto grande para TV",
    "Grands caractères pour TV",
    "TV용 큰 글씨",
    "電視大字",
  ],
  导航方式: [
    "Navigation",
    "ナビゲーション",
    "Navegación",
    "Navigation",
    "탐색 방식",
    "導覽方式",
  ],
  浏览器原生: [
    "Browser default",
    "ブラウザー標準",
    "Nativa del navegador",
    "Navigation du navigateur",
    "브라우저 기본",
    "瀏覽器預設",
  ],
  方向键与手柄: [
    "Arrow keys and gamepad",
    "方向キーとゲームパッド",
    "Teclas de dirección y mando",
    "Flèches et manette",
    "방향키 및 컨트롤러",
    "方向鍵與控制器",
  ],
  上传: ["Upload", "アップロード", "Subir", "Téléverser", "업로드", "上傳"],
  "文件管理器 · ps5-rclone": [
    "File manager · ps5-rclone",
    "ファイルマネージャー · ps5-rclone",
    "Gestor de archivos · ps5-rclone",
    "Gestionnaire de fichiers · ps5-rclone",
    "파일 관리자 · ps5-rclone",
    "檔案管理員 · ps5-rclone",
  ],
  文件管理器: [
    "File manager",
    "ファイルマネージャー",
    "Gestor de archivos",
    "Gestionnaire de fichiers",
    "파일 관리자",
    "檔案管理員",
  ],
  "在两侧选择位置，浏览文件或复制到对侧目录。": [
    "Choose a location in each pane to browse and transfer files.",
    "左右の場所を選んでファイルを閲覧・転送できます。",
    "Selecciona una ubicación en cada panel para explorar o copiar archivos al otro lado.",
    "Choisissez un emplacement de chaque côté pour parcourir ou copier des fichiers.",
    "양쪽에서 위치를 선택하여 파일을 보거나 반대편 폴더로 복사하세요.",
    "在兩側選擇位置，即可瀏覽檔案或複製到另一側的資料夾。",
  ],
  "演示使用示例文件。可双向复制或试建存储，刷新后还原。请勿输入真实凭据。": [
    "Demo with sample files. Changes reset on refresh. Use test credentials only.",
    "サンプルファイルで操作できます。再読み込みすると初期状態に戻ります。実際の認証情報は入力しないでください。",
    "La demo usa archivos de ejemplo. Prueba las copias y el almacenamiento. Al recargar se restablecen los datos. No introduzcas credenciales reales.",
    "La démo utilise des exemples. Essayez les copies et les stockages. Le rechargement réinitialise les données. Ne saisissez aucun identifiant réel.",
    "예시 파일로 복사와 저장소 설정을 체험하세요. 새로 고치면 초기화됩니다. 실제 인증 정보는 입력하지 마세요.",
    "示範使用範例檔案。可雙向複製或試著新增儲存空間，重新整理後會還原。請勿輸入真實的登入資訊。",
  ],
  "＋ 新增存储": [
    "＋ Add storage",
    "＋ ストレージを追加",
    "＋ Añadir almacenamiento",
    "＋ Ajouter un stockage",
    "＋ 저장소 추가",
    "＋ 新增儲存空間",
  ],
  新增存储: [
    "Add storage",
    "ストレージを追加",
    "Añadir almacenamiento",
    "Ajouter un stockage",
    "저장소 추가",
    "新增儲存空間",
  ],
  设置: ["Settings", "設定", "Ajustes", "Paramètres", "설정", "設定"],
  语言: ["Language", "言語", "Idioma", "Langue", "언어", "語言"],
  自动: ["Automatic", "自動", "Automático", "Automatique", "자동", "自動"],
  主题色: [
    "Accent colour",
    "テーマカラー",
    "Color del tema",
    "Couleur du thème",
    "테마 색상",
    "主題色彩",
  ],
  冰蓝: [
    "Ice blue",
    "アイスブルー",
    "Azul hielo",
    "Bleu glacier",
    "아이스 블루",
    "冰藍",
  ],
  薄荷绿: [
    "Mint",
    "ミント",
    "Verde menta",
    "Vert menthe",
    "민트 그린",
    "薄荷綠",
  ],
  琥珀橙: ["Amber", "アンバー", "Ámbar", "Ambre", "앰버 오렌지", "琥珀橙"],
  绯红: ["Crimson", "クリムゾン", "Carmesí", "Cramoisi", "크림슨", "緋紅"],
  监听地址: [
    "Listen address",
    "待受アドレス",
    "Dirección de escucha",
    "Adresse d’écoute",
    "수신 주소",
    "監聽位址",
  ],
  "监听地址在下次启动 Web UI 时生效。命令行和环境变量可覆盖此设置。": [
    "The address applies the next time Web UI starts. CLI flags and environment variables take precedence.",
    "待受アドレスは Web UI の次回起動時に反映されます。起動引数と環境変数が優先されます。",
    "La dirección se aplicará al reiniciar la interfaz web. La línea de comandos y las variables de entorno tienen prioridad.",
    "L’adresse prendra effet au prochain lancement de l’interface. Les options de commande et les variables d’environnement sont prioritaires.",
    "웹 UI를 다시 시작하면 수신 주소가 적용됩니다. 명령줄 옵션과 환경 변수가 우선합니다.",
    "監聽位址會在下次啟動網頁介面時生效。命令列選項和環境變數可覆寫此設定。",
  ],
  保存: ["Save", "保存", "Guardar", "Enregistrer", "저장", "儲存"],
  本地复制任务: [
    "Local copy tasks",
    "ローカルコピータスク",
    "Copias locales",
    "Copies locales",
    "로컬 복사 작업",
    "本機複製工作",
  ],
  "正在读取…": [
    "Loading…",
    "読み込み中…",
    "Cargando…",
    "Chargement…",
    "읽는 중…",
    "讀取中…",
  ],
  刷新: [
    "Refresh",
    "更新",
    "Actualizar",
    "Actualiser",
    "새로 고침",
    "重新整理",
  ],
  存储位置: [
    "Storage",
    "ストレージ",
    "Ubicación",
    "Emplacement",
    "저장 위치",
    "儲存位置",
  ],
  上一级: [
    "Parent folder",
    "上の階層",
    "Subir un nivel",
    "Dossier parent",
    "상위 폴더",
    "上一層",
  ],
  新建目录: [
    "New folder",
    "フォルダーを作成",
    "Crear carpeta",
    "Créer un dossier",
    "새 폴더",
    "新增資料夾",
  ],
  重命名: [
    "Rename",
    "名前を変更",
    "Cambiar nombre",
    "Renommer",
    "이름 바꾸기",
    "重新命名",
  ],
  移动到对侧: [
    "Move across",
    "反対側へ移動",
    "Mover al otro lado",
    "Déplacer de l’autre côté",
    "반대편으로 이동",
    "移動到另一側",
  ],
  删除: ["Delete", "削除", "Eliminar", "Supprimer", "삭제", "刪除"],
  配置名称: [
    "Configuration name",
    "設定名",
    "Nombre de configuración",
    "Nom de la configuration",
    "설정 이름",
    "設定名稱",
  ],
  "使用字母、数字、下划线或连字符": [
    "Use letters, numbers, underscores or hyphens",
    "英数字、アンダースコア、ハイフンを使用",
    "Usa letras, números, guiones o guiones bajos",
    "Utilisez des lettres, chiffres, tirets ou traits de soulignement",
    "영문자, 숫자, 밑줄 또는 하이픈을 사용하세요",
    "請使用英文字母、數字、底線或連字號",
  ],
  类型: ["Type", "種類", "Tipo", "Type", "유형", "類型"],
  服务地址: [
    "Server URL",
    "サーバー URL",
    "Dirección del servicio",
    "Adresse du service",
    "서비스 주소",
    "服務位址",
  ],
  主机: ["Host", "ホスト", "Servidor", "Hôte", "호스트", "主機"],
  端口: ["Port", "ポート", "Puerto", "Port", "포트", "連接埠"],
  用户名: [
    "Username",
    "ユーザー名",
    "Usuario",
    "Nom d’utilisateur",
    "사용자 이름",
    "使用者名稱",
  ],
  密码: [
    "Password",
    "パスワード",
    "Contraseña",
    "Mot de passe",
    "암호",
    "密碼",
  ],
  "Google Drive 授权": [
    "Google Drive authorization",
    "Google Drive 認証",
    "Autorización de Google Drive",
    "Autorisation Google Drive",
    "Google Drive 인증",
    "Google Drive 授權",
  ],
  "在有浏览器的电脑上使用 rclone v1.76.0 和自己的 Google 桌面应用 OAuth 凭据。将下方占位符替换为实际值，运行命令后在浏览器登录。":
    [
      "On a computer with a browser, run rclone v1.76.0 with your Google desktop OAuth credentials. Replace the placeholders below and sign in.",
      "ブラウザーのあるパソコンで rclone v1.76.0 を使います。下記の値を Google デスクトップ用 OAuth 認証情報に置き換えて実行し、ログインしてください。",
      "En un ordenador con navegador, usa rclone v1.76.0 y tus credenciales OAuth de Google para aplicaciones de escritorio. Sustituye los valores, ejecuta el comando e inicia sesión.",
      "Sur un ordinateur avec navigateur, utilisez rclone v1.76.0 et vos identifiants OAuth Google pour application de bureau. Remplacez les paramètres, lancez la commande et connectez-vous.",
      "브라우저가 있는 컴퓨터에서 rclone v1.76.0과 Google 데스크톱 앱 OAuth 인증 정보를 사용하세요. 실제 값으로 바꿔 명령을 실행한 뒤 브라우저에서 로그인하세요.",
      "在有瀏覽器的電腦上使用 rclone v1.76.0 和自己的 Google 桌面應用程式 OAuth 憑證。填入實際值，執行指令後在瀏覽器登入。",
    ],
  "演示已填入模拟授权结果。实际部署时，在电脑上运行下列命令完成 Google 登录，再回填结果。":
    [
      "Sample authorization is prefilled. On your own instance, run this command on your computer and paste the result.",
      "デモ用の認証結果を入力済みです。実環境ではパソコンで次のコマンドを実行し、結果を貼り付けてください。",
      "La demo usa una autorización simulada. En tu instalación, ejecuta este comando en un ordenador para iniciar sesión en Google y pega el resultado.",
      "La démo simule l’autorisation. Sur votre installation, exécutez cette commande sur un ordinateur, connectez-vous à Google et collez le résultat.",
      "데모는 모의 인증 결과를 사용합니다. 실제 설정 시 컴퓨터에서 아래 명령을 실행하고 Google 로그인 후 결과를 붙여넣으세요.",
      "示範已填入模擬授權結果。實際使用時，請在電腦上執行下列指令完成 Google 登入，再貼回結果。",
    ],
  "同一应用的 Client ID": [
    "Client ID for the same app",
    "同じアプリのクライアント ID",
    "Client ID de la misma aplicación",
    "Client ID de la même application",
    "같은 앱의 클라이언트 ID",
    "同一應用程式的 Client ID",
  ],
  "授权结果 JSON": [
    "Authorization result (JSON)",
    "認証結果（JSON）",
    "Resultado de autorización JSON",
    "Résultat d’autorisation JSON",
    "인증 결과 JSON",
    "授權結果 JSON",
  ],
  取消: ["Cancel", "キャンセル", "Cancelar", "Annuler", "취소", "取消"],
  创建配置: [
    "Create configuration",
    "設定を作成",
    "Crear configuración",
    "Créer la configuration",
    "설정 만들기",
    "建立設定",
  ],
  关闭: ["Close", "閉じる", "Cerrar", "Fermer", "닫기", "關閉"],
  "二进制文件，无文本预览。": [
    "Binary file. Text preview unavailable.",
    "バイナリファイルのためテキスト表示できません。",
    "Archivo binario sin vista previa de texto.",
    "Fichier binaire sans aperçu texte.",
    "바이너리 파일은 텍스트 미리보기를 지원하지 않습니다.",
    "二進位檔案無法預覽文字。",
  ],
  "…仅显示前 64 KiB": [
    "…first 64 KiB only",
    "…先頭 64 KiB のみ",
    "… solo se muestran los primeros 64 KiB",
    "… seuls les 64 premiers Kio sont affichés",
    "… 처음 64 KiB만 표시",
    "…僅顯示前 64 KiB",
  ],
  左侧: ["Left", "左側", "la izquierda", "la gauche", "왼쪽", "左側"],
  右侧: ["Right", "右側", "la derecha", "la droite", "오른쪽", "右側"],
  "已选 {0} 项": [
    "{0} selected",
    "{0} 件選択",
    "{0} seleccionados",
    "{0} sélectionnés",
    "{0}개 선택됨",
    "已選取 {0} 個項目",
  ],
  "{0} 项": [
    "{0} items",
    "{0} 件",
    "{0} elementos",
    "{0} éléments",
    "{0}개 항목",
    "{0} 個項目",
  ],
  "复制到{0}": [
    "Copy to {0}",
    "{0}へコピー",
    "Copiar a {0}",
    "Copier vers {0}",
    "{0}(으)로 복사",
    "複製到{0}",
  ],
  "复制 {0} 项到{1}": [
    "Copy {0} to {1}",
    "{0} 件を{1}へコピー",
    "Copiar {0} elementos a {1}",
    "Copier {0} éléments vers {1}",
    "{0}개 항목을 {1}(으)로 복사",
    "複製 {0} 個項目到{1}",
  ],
  目标: ["Destination", "転送先", "Destino", "Destination", "대상", "目標"],
  选择: ["Select", "選択", "Seleccionar", "Sélectionner", "선택", "選取"],
  目录: ["Folder", "フォルダー", "Carpeta", "Dossier", "폴더", "資料夾"],
  此目录为空: [
    "Empty folder",
    "空のフォルダー",
    "Esta carpeta está vacía",
    "Ce dossier est vide",
    "빈 폴더입니다",
    "這個資料夾是空的",
  ],
  读取失败: [
    "Read failed",
    "読み込み失敗",
    "Error de lectura",
    "Échec de lecture",
    "읽기 실패",
    "讀取失敗",
  ],
  "请选择其他目标目录。": [
    "Choose another destination.",
    "別の移動先を選んでください。",
    "Selecciona otra carpeta de destino.",
    "Choisissez un autre dossier de destination.",
    "다른 대상 폴더를 선택하세요.",
    "請選擇其他目標資料夾。",
  ],
  "复制 {0} 项到 {1}？目标中同名文件可能被覆盖。": [
    "Copy {0} items to {1}? Existing files may be overwritten.",
    "{0} 件を {1} にコピーしますか？同名ファイルは上書きされる場合があります。",
    "¿Copiar {0} elementos a {1}? Se podrían sobrescribir archivos con el mismo nombre.",
    "Copier {0} éléments vers {1} ? Les fichiers du même nom peuvent être écrasés.",
    "{0}개 항목을 {1}(으)로 복사할까요? 이름이 같은 파일을 덮어쓸 수 있습니다.",
    "複製 {0} 個項目到 {1}？可能會覆寫目標中同名的檔案。",
  ],
  "已加入 {0} 个本地复制任务。": [
    "Queued {0} copy tasks.",
    "{0} 件のコピーを登録しました。",
    "{0} copias locales en cola.",
    "{0} copies locales en attente.",
    "로컬 복사 작업 {0}개를 추가했습니다.",
    "已將 {0} 個本機複製工作加入佇列。",
  ],
  排队中: ["Queued", "待機中", "En cola", "En attente", "대기 중", "排隊中"],
  复制中: [
    "Copying",
    "コピー中",
    "Copiando",
    "Copie en cours",
    "복사 중",
    "複製中",
  ],
  已完成: ["Completed", "完了", "Completado", "Terminé", "완료", "已完成"],
  失败: ["Failed", "失敗", "Error", "Échec", "실패", "失敗"],
  已中断: [
    "Interrupted",
    "中断",
    "Interrumpido",
    "Interrompu",
    "중단됨",
    "已中斷",
  ],
  暂无复制任务: [
    "No copy tasks",
    "コピータスクはありません",
    "No hay copias",
    "Aucune copie",
    "복사 작업이 없습니다",
    "目前沒有複製工作",
  ],
  任务列表读取失败: [
    "Could not load tasks",
    "タスクの取得に失敗",
    "No se pudieron cargar las tareas",
    "Impossible de charger les tâches",
    "작업 목록을 읽지 못했습니다",
    "無法讀取工作清單",
  ],
  本地文件系统: [
    "Local filesystem",
    "ローカルファイルシステム",
    "Sistema de archivos local",
    "Système de fichiers local",
    "로컬 파일 시스템",
    "本機檔案系統",
  ],
  "该配置名称已存在。": [
    "That name is already in use.",
    "この設定名は使用済みです。",
    "El nombre de configuración ya existe.",
    "Ce nom de configuration existe déjà.",
    "이미 사용 중인 설정 이름입니다.",
    "這個設定名稱已存在。",
  ],
  "请粘贴 authorize 输出的 JSON 对象。": [
    "Paste the JSON object returned by authorize.",
    "authorize の JSON 出力を貼り付けてください。",
    "Pega el objeto JSON generado por authorize.",
    "Collez l’objet JSON produit par authorize.",
    "authorize 명령이 출력한 JSON 객체를 붙여넣으세요.",
    "請貼上 authorize 輸出的 JSON 物件。",
  ],
  "授权结果需要 access_token 和 refresh_token。": [
    "Both access_token and refresh_token are required.",
    "access_token と refresh_token が必要です。",
    "La autorización requiere access_token y refresh_token.",
    "L’autorisation nécessite access_token et refresh_token.",
    "인증 결과에 access_token과 refresh_token이 필요합니다.",
    "授權結果需要 access_token 和 refresh_token。",
  ],
  "配置需要继续完成，请使用 rclone config 检查。": [
    "Finish this configuration using rclone config.",
    "rclone config で設定を完了してください。",
    "Completa la configuración con rclone config.",
    "Terminez la configuration avec rclone config.",
    "설정을 완료하려면 rclone config를 확인하세요.",
    "設定尚未完成，請使用 rclone config 檢查。",
  ],
  "已创建存储 {0}。": [
    "Created storage {0}.",
    "ストレージ {0} を作成しました。",
    "Almacenamiento {0} creado.",
    "Stockage {0} créé.",
    "저장소 {0}을(를) 만들었습니다.",
    "已建立儲存空間 {0}。",
  ],
  "请输入单个文件名。": [
    "Enter a single valid name.",
    "有効な名前を一つ入力してください。",
    "Introduce un solo nombre de archivo.",
    "Saisissez un seul nom de fichier.",
    "파일 이름 하나를 입력하세요.",
    "請輸入單一檔名。",
  ],
  目标已存在: [
    "Destination exists",
    "同名の項目が存在します",
    "El destino ya existe",
    "La destination existe déjà",
    "대상이 이미 존재합니다",
    "目標已存在",
  ],
  "将 {0} 项移动到 {1}？": [
    "Move {0} items to {1}?",
    "{0} 件を {1} に移動しますか？",
    "¿Mover {0} elementos a {1}?",
    "Déplacer {0} éléments vers {1} ?",
    "{0}개 항목을 {1}(으)로 이동할까요?",
    "將 {0} 個項目移動到 {1}？",
  ],
  "删除以下项目及目录内容？": [
    "Delete these items and their folder contents?",
    "以下の項目とフォルダーの内容を削除しますか？",
    "¿Eliminar estos elementos y el contenido de las carpetas?",
    "Supprimer ces éléments et le contenu des dossiers ?",
    "선택한 항목과 폴더 내용을 삭제할까요?",
    "刪除以下項目及資料夾內容？",
  ],
  "已处理 {0} 项": [
    "Processed {0} items",
    "{0} 件処理しました",
    "{0} elementos procesados",
    "{0} éléments traités",
    "{0}개 항목 처리됨",
    "已處理 {0} 個項目",
  ],
  源: ["Source", "転送元", "Origen", "Source", "원본", "來源"],
  "网盘暂不可达，正在重试": [
    "Remote unavailable; retrying",
    "リモートに接続できません。再試行中",
    "Almacenamiento remoto no disponible; reintentando",
    "Stockage distant inaccessible, nouvel essai en cours",
    "원격 저장소에 연결할 수 없어 재시도 중",
    "暫時無法連線至雲端儲存空間，正在重試",
  ],
  "等待原 USB 盘接入": [
    "Waiting for original USB drive",
    "元の USB ドライブの接続待ち",
    "Esperando la unidad USB original",
    "En attente du disque USB d’origine",
    "기존 USB 드라이브 연결 대기 중",
    "等待原 USB 儲存裝置重新連接",
  ],
  "当前 USB 盘与原盘不符": [
    "Different USB drive connected",
    "別の USB ドライブが接続されています",
    "La unidad USB conectada es diferente",
    "Le disque USB connecté est différent",
    "다른 USB 드라이브가 연결되어 있습니다",
    "目前連接的 USB 儲存裝置與原裝置不符",
  ],
  "无法验证 USB 卷标记": [
    "USB volume marker unavailable",
    "USB 識別情報を確認できません",
    "No se puede verificar la marca USB",
    "Marqueur du volume USB invérifiable",
    "USB 볼륨 표식을 확인할 수 없습니다",
    "無法驗證 USB 磁碟區標記",
  ],
  路径暂不可用: [
    "Path unavailable",
    "パスが利用できません",
    "Ruta no disponible",
    "Chemin indisponible",
    "경로를 사용할 수 없습니다",
    "暫時無法存取此路徑",
  ],
  存储身份需要确认: [
    "Storage identity needs confirmation",
    "ストレージの確認が必要です",
    "Confirma la identidad del almacenamiento",
    "Identité du stockage à confirmer",
    "저장소 확인이 필요합니다",
    "需要確認儲存空間的身分",
  ],
  无法验证原存储: [
    "Cannot verify original storage",
    "元のストレージを確認できません",
    "No se puede verificar el almacenamiento original",
    "Impossible de vérifier le stockage d’origine",
    "기존 저장소를 확인할 수 없습니다",
    "無法驗證原儲存空間",
  ],
  确认使用当前存储: [
    "Use current storage",
    "現在のストレージを使用",
    "Usar el almacenamiento actual",
    "Utiliser le stockage actuel",
    "현재 저장소 사용",
    "確認使用目前的儲存空間",
  ],
  "确认将任务的{0}设为 {1} 并继续？": [
    "Use {1} as the task’s {0} and continue?",
    "タスクの{0}に {1} を使用して続行しますか？",
    "¿Usar {1} como {0} de la tarea y continuar?",
    "Utiliser {1} comme {0} de la tâche et continuer ?",
    "이 작업의 {0}을(를) {1}(으)로 지정하고 계속할까요?",
    "確認將工作的{0}設為 {1} 並繼續？",
  ],
};
const memoryPrefs = new Map();
const prefs = {
  getItem(key) {
    try {
      return localStorage.getItem(key) ?? memoryPrefs.get(key);
    } catch {
      return memoryPrefs.get(key);
    }
  },
  setItem(key, value) {
    memoryPrefs.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};
let preference = prefs.getItem("ps5-language") || "auto";
const browserTag = navigator.languages?.[0] || navigator.language || "";
function detectLanguage(tag) {
  const [base, ...parts] = tag.toLowerCase().split(/[-_]/);
  if (base === "zh") {
    if (parts[0] === "hant") return "zh-Hant";
    if (parts[0] === "hans") return "zh-Hans";
    return ["tw", "hk", "mo"].includes(parts[0]) ? "zh-Hant" : "zh-Hans";
  }
  return ["ja", "es", "fr", "ko"].includes(base) ? base : "en";
}
const automaticLanguage = detectLanguage(browserTag);
if (preference === "zh") preference = "zh-Hans";
let language = ["zh-Hans", "zh-Hant", "en", "ja", "es", "fr", "ko"].includes(
  preference,
)
  ? preference
  : automaticLanguage;
function tr(key, ...args) {
  const translated =
    language === "zh-Hans"
      ? key
      : (translations[key]?.[
          { en: 0, ja: 1, es: 2, fr: 3, ko: 4, "zh-Hant": 5 }[language]
        ] ?? key);
  return translated.replace(/\{(\d+)\}/g, (_, i) => String(args[i]));
}
const labels = [];
function localize(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (translations[node.data.trim()]) {
      const key = node.data.trim();
      const apply = () => (node.data = tr(key));
      labels.push(apply);
      apply();
    }
  }
  for (const el of root.querySelectorAll("[title],[aria-label]")) {
    for (const attr of ["title", "aria-label"])
      if (el.hasAttribute(attr)) {
        const key = el.getAttribute(attr);
        const apply = () => el.setAttribute(attr, tr(key));
        labels.push(apply);
        apply();
      }
  }
}
document.documentElement.lang = language;
document.documentElement.dataset.theme = prefs.getItem("ps5-theme") || "red";
function applySystemPreferences() {
  const consoleUI =
    /PlayStation/i.test(navigator.userAgent) || matchMedia("tv").matches;
  let hasPad = false;
  try {
    hasPad = Array.from(navigator.getGamepads?.() || []).some(
      (p) => p?.mapping === "standard",
    );
  } catch {}
  const scale = prefs.getItem("ps5-scale") || "auto",
    navigation = prefs.getItem("ps5-navigation") || "auto";
  document.documentElement.dataset.scale =
    scale === "auto" ? (consoleUI ? "tv" : "normal") : scale;
  document.documentElement.dataset.navigation =
    navigation === "auto"
      ? consoleUI || hasPad
        ? "directional"
        : "native"
      : navigation;
  document.dispatchEvent(new Event("navigationchange"));
}
applySystemPreferences();
for (const event of ["gamepadconnected", "gamepaddisconnected", "pageshow"])
  window.addEventListener(event, applySystemPreferences);
matchMedia("tv").addEventListener?.("change", applySystemPreferences);
localize(document);

function setLanguage(value) {
  preference = value;
  prefs.setItem("ps5-language", value);
  language = value === "auto" ? automaticLanguage : value;
  document.documentElement.lang = language;
  for (const apply of labels) apply();
}
export {
  applySystemPreferences,
  tr,
  localize,
  language,
  prefs,
  preference,
  setLanguage,
};
