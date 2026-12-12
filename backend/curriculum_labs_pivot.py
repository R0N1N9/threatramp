"""Pre-verified 8 Infrastructure-Pivoting Labs with deterministic paths & benign decoys."""

from __future__ import annotations

from backend.core.models import DiamondModelSummary, PivotEdge, PivotLab, PivotNode


def build_pivot_labs() -> list[PivotLab]:
    return [
        PivotLab(
            id="pivot-01-lumma-clickfix",
            day=4,
            title="Lumma Stealer ClickFix Delivery & C2 Cluster",
            difficulty="intermediate",
            scenario=(
                "An endpoint alerted on a ClickFix PowerShell download from `verify-captcha-cdn.shop`. "
                "Pivot across passive DNS, TLS certificates, and hosting ASNs to isolate the real "
                "Lumma C2 cluster while flagging Cloudflare CDN and Google DNS decoys."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="domain", value="verify-captcha-cdn.shop", label="Seed Lure Domain", is_malicious=True, metadata={"first_seen": "2025-05-18", "registrar": "NiceNIC"}),
                PivotNode(id="n2", type="ip", value="104.21.44.19", label="Cloudflare Shared Edge IP", is_decoy=True, decoy_reason="Shared Cloudflare CDN reverse proxy serving thousands of benign sites."),
                PivotNode(id="n3", type="hash", value="e3b0c44298fc1c149afbf4c8996fb924", label="Lumma Stage-2 PE", is_malicious=True, metadata={"family": "Lumma Stealer", "type": "PE32"}),
                PivotNode(id="n4", type="domain", value="telemetry-sync-v4.top", label="Lumma C2 Gate", is_malicious=True, metadata={"uri": "/api/v1/gate"}),
                PivotNode(id="n5", type="ip", value="198.51.100.64", label="Bulletproof VPS Origin", is_malicious=True, metadata={"asn": "AS64512", "country": "NL"}),
                PivotNode(id="n6", type="ip", value="8.8.8.8", label="Google Public DNS", is_decoy=True, decoy_reason="Public recursive DNS resolver; never block or attribute as C2."),
            ],
            edges=[
                PivotEdge(source="n1", target="n2", relation="resolves_to"),
                PivotEdge(source="n1", target="n3", relation="drops"),
                PivotEdge(source="n3", target="n4", relation="communicates_with"),
                PivotEdge(source="n4", target="n5", relation="resolves_to"),
                PivotEdge(source="n3", target="n6", relation="queries_dns"),
            ],
            expected_malicious_node_ids=["n1", "n3", "n4", "n5"],
            expected_decoy_node_ids=["n2", "n6"],
            expected_malware_family="Lumma Stealer",
            expected_attack_ids=["T1204", "T1555", "T1071"],
            diamond_model=DiamondModelSummary(
                adversary="Lumma MaaS Affiliate (ClickFix Cluster)",
                capability="ClickFix PowerShell -> Lumma Stealer v4",
                infrastructure="verify-captcha-cdn.shop -> telemetry-sync-v4.top (198.51.100.64)",
                victim="Enterprise Windows Endpoints",
            ),
            explanation=(
                "The lure domain sits behind Cloudflare (decoy). Pivoting through the dropped PE hash "
                "reveals the real backend C2 domain and bulletproof VPS origin while ignoring 8.8.8.8."
            ),
        ),
        PivotLab(
            id="pivot-02-latrodectus-asn",
            day=4,
            title="Latrodectus Shared-ASN & TLS Fingerprint Pivot",
            difficulty="intermediate",
            scenario=(
                "A phishing email delivered an MSI installer communicating with `198.51.100.102`. "
                "Pivot via shared JARM/TLS cert and bulletproof ASN to uncover sibling C2 servers "
                "while filtering out Quad9 DNS and a shared Let's Encrypt CA intermediate."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="ip", value="198.51.100.102", label="Seed C2 IP", is_malicious=True, metadata={"port": "443", "jarm": "2ad2ad0002ad2ad22c"}),
                PivotNode(id="n2", type="cert", value="sha1:99aa44bb22cc11dd", label="Self-Signed Latro Cert", is_malicious=True, metadata={"cn": "localhost.localdomain"}),
                PivotNode(id="n3", type="ip", value="198.51.100.109", label="Sibling C2 IP", is_malicious=True, metadata={"asn": "AS64519"}),
                PivotNode(id="n4", type="domain", value="invoice-portal-doc.xyz", label="Delivery Domain", is_malicious=True),
                PivotNode(id="n5", type="ip", value="9.9.9.9", label="Quad9 Public DNS", is_decoy=True, decoy_reason="Public DNS resolver used by sandbox connectivity checks."),
                PivotNode(id="n6", type="cert", value="Let's Encrypt R3", label="Public CA Intermediate", is_decoy=True, decoy_reason="Shared public Certificate Authority; not an exclusive adversary pivot."),
            ],
            edges=[
                PivotEdge(source="n1", target="n2", relation="signed_by"),
                PivotEdge(source="n2", target="n3", relation="signed_by"),
                PivotEdge(source="n4", target="n1", relation="resolves_to"),
                PivotEdge(source="n4", target="n6", relation="signed_by"),
                PivotEdge(source="n1", target="n5", relation="queries_dns"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="Latrodectus",
            expected_attack_ids=["T1566", "T1071", "T1218"],
            diamond_model=DiamondModelSummary(
                adversary="Initial Access Broker (Latrodectus)",
                capability="MSI/DLL Loader with RC4 HTTPS C2",
                infrastructure="198.51.100.102 & 198.51.100.109 sharing self-signed TLS cert",
                victim="North American & European Finance Orgs",
            ),
            explanation=(
                "Unique self-signed TLS certificates are strong infrastructure pivots, whereas public "
                "CA intermediates (Let's Encrypt R3) and Quad9 DNS are classic analyst-hygiene decoys."
            ),
        ),
        PivotLab(
            id="pivot-03-ivanti-spawn",
            day=5,
            title="Edge VPN Compromise (CVE-2025-0282) & SPAWN Staging",
            difficulty="senior",
            scenario=(
                "Forensic triage of an Ivanti Connect Secure appliance shows outbound curl requests "
                "to `203.0.113.18`. Trace the staging server, shared SSH key fingerprint, and secondary "
                "exfil relay while ignoring an internal RFC1918 syslog server and Cloudflare DNS."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="ip", value="203.0.113.18", label="Seed Staging IP", is_malicious=True, metadata={"service": "HTTPS/443"}),
                PivotNode(id="n2", type="hash", value="4b825dc642cb6eb9a060e54bf8d69288", label="SPAWN LD_PRELOAD .so", is_malicious=True),
                PivotNode(id="n3", type="domain", value="ssl-gateway-check.org", label="Secondary Exfil Relay", is_malicious=True),
                PivotNode(id="n4", type="ip", value="203.0.113.24", label="Relay VPS", is_malicious=True),
                PivotNode(id="n5", type="ip", value="10.0.12.5", label="Internal Syslog Server", is_decoy=True, decoy_reason="RFC1918 internal corporate logging server."),
                PivotNode(id="n6", type="ip", value="1.1.1.1", label="Cloudflare Public DNS", is_decoy=True, decoy_reason="Public recursive resolver; benign decoy."),
            ],
            edges=[
                PivotEdge(source="n1", target="n2", relation="drops"),
                PivotEdge(source="n2", target="n3", relation="communicates_with"),
                PivotEdge(source="n3", target="n4", relation="resolves_to"),
                PivotEdge(source="n1", target="n5", relation="logged_by"),
                PivotEdge(source="n3", target="n6", relation="queries_dns"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="SPAWN",
            expected_attack_ids=["T1190", "T1556", "T1505"],
            diamond_model=DiamondModelSummary(
                adversary="Edge-Targeting Espionage Cluster",
                capability="CVE-2025-0282 Exploit + SPAWN LD_PRELOAD Harvester",
                infrastructure="203.0.113.18 staging -> ssl-gateway-check.org (203.0.113.24)",
                victim="Perimeter SSL VPN Appliances",
            ),
            explanation=(
                "Always scrub RFC1918 addresses (10.0.12.5) and public DNS (1.1.1.1) before "
                "publishing outbound firewall blocks or Diamond Model briefs."
            ),
        ),
        PivotLab(
            id="pivot-04-akira-rmm-exfil",
            day=5,
            title="Akira Ransomware RMM & Exfil Infrastructure",
            difficulty="senior",
            scenario=(
                "An SSL VPN login from `198.51.100.210` preceded unauthorized AnyDesk and Rclone "
                "activity. Pivot to identify the attacker's VPN exit, SFTP exfil endpoint, and "
                "associated Akira encryptor hash while flagging legitimate AnyDesk relay infrastructure."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="ip", value="198.51.100.210", label="Seed VPN Brute-Force IP", is_malicious=True),
                PivotNode(id="n2", type="domain", value="relay.net.anydesk.com", label="Official AnyDesk Relay", is_decoy=True, decoy_reason="Legitimate vendor RMM infrastructure; flag as dual-use decoy, not dedicated attacker infra."),
                PivotNode(id="n3", type="ip", value="203.0.113.88", label="Dedicated SFTP Exfil Server", is_malicious=True, metadata={"port": "2222"}),
                PivotNode(id="n4", type="hash", value="9f86d081884c7d659a2feaa0c55ad015", label="Akira ESXi Encryptor", is_malicious=True),
                PivotNode(id="n5", type="asn", value="AS64522", label="Bulletproof Hosting ASN", is_malicious=True),
                PivotNode(id="n6", type="ip", value="172.16.4.10", label="Internal ESXi Host", is_decoy=True, decoy_reason="RFC1918 victim asset, not attacker infrastructure."),
            ],
            edges=[
                PivotEdge(source="n1", target="n5", relation="hosted_on"),
                PivotEdge(source="n5", target="n3", relation="hosted_on"),
                PivotEdge(source="n1", target="n2", relation="communicates_with"),
                PivotEdge(source="n3", target="n4", relation="staged_with"),
                PivotEdge(source="n4", target="n6", relation="targets"),
            ],
            expected_malicious_node_ids=["n1", "n3", "n4", "n5"],
            expected_decoy_node_ids=["n2", "n6"],
            expected_malware_family="Akira",
            expected_attack_ids=["T1133", "T1219", "T1486"],
            diamond_model=DiamondModelSummary(
                adversary="Akira Ransomware Affiliate",
                capability="SSL VPN Abuse + Rclone SFTP + ESXi Encryptor",
                infrastructure="AS64522 (198.51.100.210, 203.0.113.88)",
                victim="Enterprise Virtualization (ESXi)",
            ),
            explanation=(
                "Dual-use vendor domains (AnyDesk) and RFC1918 victim hosts must be separated from "
                "dedicated adversary-controlled SFTP/VPN infrastructure."
            ),
        ),
        PivotLab(
            id="pivot-05-socgholish-tds",
            day=6,
            title="SocGholish Compromised CMS -> TDS -> Payload Chain",
            difficulty="intermediate",
            scenario=(
                "A user downloaded `Chrome.Update.zip` after visiting a compromised local news site. "
                "Distinguish the compromised benign CMS site and Akamai CDN from the adversary's "
                "dedicated TDS gate and C2 domain."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="hash", value="d41d8cd98f00b204e9800998ecf8427e", label="Seed Chrome.Update.js", is_malicious=True),
                PivotNode(id="n2", type="domain", value="update-browser-cdn.xyz", label="SocGholish TDS Gate", is_malicious=True),
                PivotNode(id="n3", type="ip", value="198.51.100.145", label="TDS Backend IP", is_malicious=True),
                PivotNode(id="n4", type="domain", value="cdn-static-telemetry.top", label="Stage-2 C2 Domain", is_malicious=True),
                PivotNode(id="n5", type="domain", value="local-community-news.example", label="Compromised Benign CMS", is_decoy=True, decoy_reason="Compromised third-party WordPress site; remediate/notify rather than attributing as actor-owned C2."),
                PivotNode(id="n6", type="ip", value="23.200.10.15", label="Akamai Shared CDN", is_decoy=True, decoy_reason="Shared commercial CDN IP."),
            ],
            edges=[
                PivotEdge(source="n5", target="n2", relation="redirects_to"),
                PivotEdge(source="n2", target="n1", relation="drops"),
                PivotEdge(source="n2", target="n3", relation="resolves_to"),
                PivotEdge(source="n1", target="n4", relation="communicates_with"),
                PivotEdge(source="n5", target="n6", relation="hosted_on"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="SocGholish",
            expected_attack_ids=["T1189", "T1659", "T1059"],
            diamond_model=DiamondModelSummary(
                adversary="TA569 / SocGholish Operators",
                capability="Injected CMS JS -> TDS -> Fake Update Loader",
                infrastructure="update-browser-cdn.xyz (198.51.100.145) + cdn-static-telemetry.top",
                victim="Corporate Browser Users",
            ),
            explanation=(
                "Separating compromised legitimate websites from dedicated TDS/C2 infrastructure is "
                "essential to avoid over-blocking and flawed attribution."
            ),
        ),
        PivotLab(
            id="pivot-06-entra-aitm-proxy",
            day=6,
            title="Cloud Identity AiTM & Device-Code Phishing Cluster",
            difficulty="senior",
            scenario=(
                "Entra ID logs show an anomalous device-code sign-in from `203.0.113.170`. Pivot "
                "across Evilginx/phishing lure domains and shared registrant email while excluding "
                "Microsoft's legitimate `login.microsoftonline.com` endpoint."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="ip", value="203.0.113.170", label="Seed AiTM Proxy IP", is_malicious=True),
                PivotNode(id="n2", type="domain", value="m365-auth-verify.online", label="Phishing Lure Domain", is_malicious=True),
                PivotNode(id="n3", type="email", value="ops-reg-992@proton-priv.invalid", label="Shared Registrant Email", is_malicious=True),
                PivotNode(id="n4", type="domain", value="sso-sharepoint-doc.online", label="Sibling Lure Domain", is_malicious=True),
                PivotNode(id="n5", type="domain", value="login.microsoftonline.com", label="Microsoft Entra Endpoint", is_decoy=True, decoy_reason="Legitimate identity provider proxied by AiTM kit."),
                PivotNode(id="n6", type="ip", value="192.168.1.1", label="Home Router RFC1918", is_decoy=True, decoy_reason="Private RFC1918 address from X-Forwarded-For noise."),
            ],
            edges=[
                PivotEdge(source="n2", target="n1", relation="resolves_to"),
                PivotEdge(source="n2", target="n3", relation="registered_by"),
                PivotEdge(source="n4", target="n3", relation="registered_by"),
                PivotEdge(source="n1", target="n5", relation="proxies_to"),
                PivotEdge(source="n1", target="n6", relation="forwarded_header"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="AiTM-DeviceCode-Kit",
            expected_attack_ids=["T1528", "T1557", "T1078"],
            diamond_model=DiamondModelSummary(
                adversary="BEC / Cloud Identity Threat Cluster",
                capability="AiTM Reverse Proxy + OAuth Device-Code Phishing",
                infrastructure="203.0.113.170 + m365-auth-verify.online / sso-sharepoint-doc.online",
                victim="Microsoft 365 & Entra ID Tenants",
            ),
            explanation=(
                "Pivoting on unique registrant metadata uncovers pre-staged sibling phishing domains "
                "before they launch, while keeping login.microsoftonline.com strictly out of blocklists."
            ),
        ),
        PivotLab(
            id="pivot-07-toolshell-webshell",
            day=7,
            title="SharePoint ToolShell (CVE-2025-53770) Post-Exploit Pivot",
            difficulty="principal",
            scenario=(
                "An IIS log shows ToolShell exploitation from `198.51.100.190` dropping an ASPX "
                "web shell. Pivot to the attacker's secondary C2 and ASN while filtering out a "
                "benign Shodan scanner IP and internal SharePoint DB server."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="ip", value="198.51.100.190", label="Seed Exploit Source IP", is_malicious=True),
                PivotNode(id="n2", type="hash", value="7c4a8d09ca3762af61e59520943dc264", label="Dropped spinstall0.aspx", is_malicious=True),
                PivotNode(id="n3", type="domain", value="update-ms-telemetry.net", label="Post-Exploit C2", is_malicious=True),
                PivotNode(id="n4", type="ip", value="203.0.113.201", label="C2 VPS", is_malicious=True),
                PivotNode(id="n5", type="ip", value="66.240.205.34", label="Shodan Research Scanner", is_decoy=True, decoy_reason="Known internet-wide benign research scanner, unrelated to web shell drop."),
                PivotNode(id="n6", type="ip", value="10.20.5.14", label="Internal SQL Backend", is_decoy=True, decoy_reason="Internal RFC1918 SharePoint database server."),
            ],
            edges=[
                PivotEdge(source="n1", target="n2", relation="drops"),
                PivotEdge(source="n2", target="n3", relation="communicates_with"),
                PivotEdge(source="n3", target="n4", relation="resolves_to"),
                PivotEdge(source="n1", target="n5", relation="co_observed_in_logs"),
                PivotEdge(source="n2", target="n6", relation="queries_internal_db"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="ToolShell-WebShell",
            expected_attack_ids=["T1190", "T1505", "T1059"],
            diamond_model=DiamondModelSummary(
                adversary="Mass-Exploitation WebShell Operator",
                capability="CVE-2025-53770 Deserialization -> spinstall0.aspx",
                infrastructure="198.51.100.190 -> update-ms-telemetry.net (203.0.113.201)",
                victim="On-Premises SharePoint Servers",
            ),
            explanation=(
                "High-profile KEV disclosures always attract benign internet scanners (Shodan/Censys). "
                "Separating opportunistic scanners from the actor who dropped the web shell prevents noisy IOCs."
            ),
        ),
        PivotLab(
            id="pivot-08-ransomhub-byovd",
            day=7,
            title="RansomHub BYOVD EDR-Killer & Cloud Exfil Pivot",
            difficulty="principal",
            scenario=(
                "An incident response capture links a signed-driver EDR killer (`edrk.exe`) to "
                "RansomHub staging infrastructure. Trace the staging IP, Go encryptor, and C2 "
                "while flagging Microsoft Symbol Server and GitHub raw content as benign decoys."
            ),
            seed_ioc_id="n1",
            nodes=[
                PivotNode(id="n1", type="hash", value="5d41402abc4b2a76b9719d911017c592", label="Seed BYOVD Driver Loader", is_malicious=True),
                PivotNode(id="n2", type="ip", value="203.0.113.230", label="Staging & C2 Server", is_malicious=True),
                PivotNode(id="n3", type="hash", value="098f6bcd4621d373cade4e832627b4f6", label="RansomHub Go Encryptor", is_malicious=True),
                PivotNode(id="n4", type="domain", value="sync-storage-node.xyz", label="Exfil Coordination Domain", is_malicious=True),
                PivotNode(id="n5", type="domain", value="msdl.microsoft.com", label="Microsoft Symbol Server", is_decoy=True, decoy_reason="Legitimate Microsoft symbol server queried during benign debugging/telemetry."),
                PivotNode(id="n6", type="ip", value="140.82.112.4", label="GitHub Shared IP", is_decoy=True, decoy_reason="Shared GitHub hosting infrastructure."),
            ],
            edges=[
                PivotEdge(source="n1", target="n2", relation="downloaded_from"),
                PivotEdge(source="n2", target="n3", relation="hosts"),
                PivotEdge(source="n3", target="n4", relation="communicates_with"),
                PivotEdge(source="n1", target="n5", relation="queries_symbols"),
                PivotEdge(source="n2", target="n6", relation="mirrored_tool_from"),
            ],
            expected_malicious_node_ids=["n1", "n2", "n3", "n4"],
            expected_decoy_node_ids=["n5", "n6"],
            expected_malware_family="RansomHub",
            expected_attack_ids=["T1685", "T1486", "T1567"],
            diamond_model=DiamondModelSummary(
                adversary="RansomHub Affiliate",
                capability="BYOVD EDR Killer + Cross-Platform Go Encryptor",
                infrastructure="203.0.113.230 + sync-storage-node.xyz",
                victim="Hybrid Windows & Linux Enterprise Fleet",
            ),
            explanation=(
                "Pivoting from the BYOVD loader hash to the staging IP exposes both the RansomHub "
                "encryptor and exfiltration domain while preserving benign Microsoft/GitHub endpoints."
            ),
        ),
    ]
