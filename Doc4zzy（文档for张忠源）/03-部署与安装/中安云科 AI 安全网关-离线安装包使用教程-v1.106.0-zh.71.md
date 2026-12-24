# 中安云科 AI 安全网关 离线安装包使用教程

版本 v1.106.0-zh.71，适用安装包 `litellm-offline-v1.106.0-zh.71.tar.gz`，适用产品版本 v1.106.0-zh.71

本教程面向实施与运维人员，说明如何在一台全新的 Linux 服务器上使用离线安装包完成部署、激活授权，以及日常启停、日志查看、备份与卸载。全程不需要外网。

安装包自带产品运行所需的一切：六个容器镜像、Docker 引擎、Docker Compose 二进制、编排文件、初始化脚本和运维命令。目标机只需要一个干净的 64 位 Linux 系统。

主线流程是安装与授权：解压安装包、执行安装向导、确认服务状态、导入厂商签发的授权文件。安装向导默认启用 HTTPS，但 HTTPS 证书与流式响应属于可选配置，不影响主流程，统一放在第 11 章说明。

## 目录

- [1 概述](#1-概述)
  - [1.1 环境要求](#11-环境要求)
  - [1.2 安装包结构](#12-安装包结构)
  - [1.3 安装后的目录结构](#13-安装后的目录结构)
- [2 安装前准备](#2-安装前准备)
  - [2.1 端口占用检查](#21-端口占用检查)
  - [2.2 磁盘与内存检查](#22-磁盘与内存检查)
- [3 执行安装](#3-执行安装)
  - [3.1 向导第 1 至 3 步：目录、端口、账号](#31-向导第-1-至-3-步目录端口账号)
  - [3.2 向导第 4 步：上游模型 Key](#32-向导第-4-步上游模型-key)
  - [3.3 向导第 5 步：HTTPS 访问（可选）](#33-向导第-5-步https-访问可选)
  - [3.4 向导第 6 步：安装确认](#34-向导第-6-步安装确认)
- [4 安装过程说明](#4-安装过程说明)
- [5 安装结果确认](#5-安装结果确认)
- [6 授权激活](#6-授权激活)
- [7 授权信息查看](#7-授权信息查看)
- [8 日常运维](#8-日常运维)
  - [8.1 日志与排障](#81-日志与排障)
  - [8.2 数据备份](#82-数据备份)
- [9 升级与卸载](#9-升级与卸载)
  - [9.1 升级](#91-升级)
  - [9.2 卸载](#92-卸载)
  - [9.3 常见安装报错](#93-常见安装报错)
  - [9.4 干净重装](#94-干净重装)
- [10 常见问题](#10-常见问题)
- [11 可选配置：HTTPS 与流式响应](#11-可选配置https-与流式响应)
  - [11.1 HTTPS 访问与证书管理](#111-https-访问与证书管理)
  - [11.2 流式响应说明](#112-流式响应说明)
- [附录 A 安装参数速查](#附录-a-安装参数速查)
- [附录 B 运维命令速查](#附录-b-运维命令速查)

## 1 概述

### 1.1 环境要求

| 项目 | 要求 |
| --- | --- |
| 操作系统 | Linux x86_64，使用 systemd（麒麟 V10、CentOS 7 以上、Ubuntu 18.04 以上均可） |
| CPU 与内存 | 2 核 4 GiB 起，建议 4 核 8 GiB |
| 磁盘 | 至少 20 GiB 可用空间，安装包约 1.8 GiB，解压后约 4.9 GiB，镜像加载占用约 2.28 GiB |
| 权限 | root，或具备 sudo 权限的账号 |
| 网络 | 无需外网，管理界面与模型调用走内网即可 |
| 端口 | 默认占用 443 HTTPS 管理界面、80 HTTP 跳转、9090 监控；4000 网关、5432、6379、8787 仅本机回环 |

目标机已有 Docker 也可以，安装脚本会自动识别并跳过引擎安装。如需强制跳过，安装时加 `--skip-docker`。

### 1.2 安装包结构

解压后的安装包目录如下，文件名与层级和实际包一致，排列顺序与实际目录的 `ll -a` 输出一致。

```text
litellm-offline-v1.106.0-zh.71/
├── .env.example
├── README-安装说明.md
├── assets/
│   ├── favicon.png
│   └── logo.png
├── bin/
│   └── docker-compose
├── config/
│   ├── config.yaml
│   └── nginx.conf
├── docker-compose.yml
├── images/
│   ├── headroom-offline-v1.106.0-zh.8.tar
│   ├── litellm-zhcn-v1.106.0-zh.71.tar
│   ├── nginx-1.27-alpine.tar
│   ├── postgres-16.4.tar
│   ├── prometheus-v2.55.1.tar
│   └── redis-7.4.2-alpine.tar
├── install.sh
├── litellm
├── prometheus.yml
├── scripts/
│   ├── _lib.sh
│   ├── backup-db.sh
│   ├── create-ui-admin.sh
│   ├── enable-coordination-redis.sh
│   ├── install-docker.sh
│   ├── load-images.sh
│   ├── logs.sh
│   ├── preflight.sh
│   ├── reload-litellm-env.sh
│   ├── restart.sh
│   ├── restore-db.sh
│   ├── seed-models.sh
│   ├── setup-compression.sh
│   ├── start.sh
│   ├── status.sh
│   ├── stop.sh
│   └── update-compose-refs.sh
├── uninstall.sh
└── vendor/
    └── docker/
        ├── daemon.json
        ├── docker-26.0.1.tgz
        └── docker.service
```

关键文件说明：

- `.env.example`：环境变量模板，安装时据此生成 `.env`
- `install.sh`：安装入口，不带参数为交互式向导
- `litellm`：安装完成后的运维入口，提供启停、状态、日志、备份等命令
- `uninstall.sh`：卸载脚本，支持保留数据、清空数据、完全卸载三种模式
- `docker-compose.yml`：容器编排定义，含授权状态与证书目录挂载
- `images/`：六个容器镜像 tar 包：网关、nginx、压缩服务、数据库、缓存、监控
- `scripts/`：启动、停止、状态、备份恢复、模型初始化、创建管理员等运维脚本
- `bin/docker-compose`：Compose v2 静态二进制，目标机无需安装插件
- `vendor/docker/`：Docker 26.0.1 静态二进制与 systemd 配置
- `assets/`：界面 Logo 与浏览器图标
- `README-安装说明.md`：随包说明，与本教程互为补充

安装包里没有 `certs` 目录，这是正常的。证书在安装过程中启用 HTTPS 时才生成，位置在安装目录下，见下一节。

### 1.3 安装后的目录结构

安装完成后，安装目录（默认 `/opt/litellm`）比安装包多出运行所需的数据与配置，排列顺序同样与实际目录的 `ll -a` 输出一致。

```text
/opt/litellm/
├── .env
├── .env.example
├── README-安装说明.md
├── assets/
│   ├── favicon.png
│   └── logo.png
├── backups/
├── bin/
│   └── docker-compose
├── certs/
│   ├── server.crt
│   └── server.key
├── config/
│   ├── config.yaml
│   └── nginx.conf
├── data/
│   ├── headroom/
│   ├── license/
│   │   └── license.zayk
│   ├── postgres/
│   ├── prometheus/
│   └── redis/
├── docker-compose.yml
├── images/
├── install.sh
├── litellm
├── prometheus.yml
├── scripts/
│   └── ...（与安装包内 17 个脚本相同）
├── uninstall.sh
└── vendor/
    └── docker/
        ├── daemon.json
        ├── docker-26.0.1.tgz
        └── docker.service
```

关键目录说明：

- `.env`：运行配置与密钥，权限 600，含管理员账号、主密钥、数据库密码、HTTPS 端口
- `certs/`：启用 HTTPS 时的证书与私钥；未启用 HTTPS 时不生成
- `config/`：`config.yaml` 与 `nginx.conf`，安装脚本修改前会保留一份 `.bak` 备份
- `data/`：持久化数据，含 `postgres`、`redis`、`prometheus`、`headroom`、`license` 五个子目录
- `data/postgres/`：数据库文件，升级或调整配置前先执行 `./litellm backup`
- `backups/`：`./litellm backup` 生成的数据库备份
- `images/`：镜像加载后不保留 tar 文件，目录为空
- `assets/`：界面 Logo，可替换为自己的图片后重启生效

卸载时 `--purge` 与 `--all` 会删除 `data/`、`certs/` 与 `.env`，需要保留授权与证书时请先备份。

## 2 安装前准备

把安装包上传到目标机的 `/opt` 目录，执行下面的解压命令。解压本身不做任何系统改动，只是把镜像、脚本和配置展开到目录里。

```bash
cd /opt
tar -zxvf litellm-offline-v1.106.0-zh.71.tar.gz
ls -d litellm-offline-v1.106.0-zh.71
```

命令执行完会得到一个与安装包同名的目录，例如 `litellm-offline-v1.106.0-zh.71`，进入后可以看到完整的安装文件，包括镜像目录 `images`、安装脚本 `install.sh` 和运维命令 `litellm`。

解压出的目录名随安装包版本变化。升级到新版本后目录名也会跟着变，例如换成 zh.50 的包解压出来就是 `litellm-offline-v1.106.0-zh.50`。执行后续命令时请按实际解压出来的目录名替换，或者直接用通配符匹配：

```bash
cd /opt/litellm-offline-v1.106.0-zh.*
```

![解压安装包并查看目录结构](./安装包使用教程-截图/01-extract.png)

如需解压到其它位置，用 `-C` 指定目标目录，例如 `tar -zxvf litellm-offline-v1.106.0-zh.71.tar.gz -C /data`。解压后的目录约 4 GiB，请确认目标分区有足够空间。

### 2.1 端口占用检查

安装向导会在选择端口时自动检测占用情况，被占用会提示重新输入。也可以提前手工确认。

```bash
ss -lntp | grep -E ':443|:80|:4000|:9090|:5432|:6379|:8787'
```

### 2.2 磁盘与内存检查

```bash
df -h /
free -g
```

磁盘不足 20 GiB 时安装会在复制镜像阶段失败，建议提前清理。

## 3 执行安装

进入解压目录后执行安装脚本。不带任何参数即进入交互式向导，全程按提示回车或输入即可。下面的目录名以 zh.50 为例，实际请用你解压出来的那个目录名。

```bash
cd /opt/litellm-offline-v1.106.0-zh.71
sudo ./install.sh
```

### 3.1 向导第 1 至 3 步：目录、端口、账号

![安装向导：安装目录、端口与管理员账号](./安装包使用教程-截图/02-wizard-1.png)

第 1 步，安装目录与端口。默认安装到 `/opt/litellm`，管理界面端口默认 4000，监控端口默认 9090。端口被占用会立即提示并允许重填。

第 2 步，依赖端口。数据库、Redis、压缩服务三个端口只监听 127.0.0.1，供容器内部使用。同一台机器部署多套时需要改开，避免冲突。

第 3 步，管理员账号。这里填写管理员邮箱，同时作为登录用户名，默认 admin@sinocipher.local，必须是邮箱格式。密码可以选择自动生成随机值，也可以自己设置，系统密码策略要求至少 12 位，不足会要求重新输入。

### 3.2 向导第 4 步：上游模型 Key

第 4 步，上游模型 Key。填入 DeepSeek API Key 时，安装完成后会自动创建 deepseek-flash、deepseek-v4-pro 等模型分组，价格按官方峰谷价写入。留空则跳过，装好后在管理界面添加。

### 3.3 向导第 5 步：HTTPS 访问（可选）

![安装向导：HTTPS 访问配置](./安装包使用教程-截图/03-wizard-2.png)

第 5 步询问是否启用 HTTPS，默认启用。HTTPS 不是安装与授权主流程的必要条件，这里按默认值继续即可；需要自定义证书、端口或关闭 HTTPS 时，配置方法统一在第 11 章说明。

选择启用后依次输入 HTTPS 端口与 HTTP 跳转端口，默认 443 与 80。随后询问是否使用已有证书：

- 选择否，脚本自动生成自签证书，有效期 10 年，SAN 包含本机 IP、127.0.0.1 与主机名，保存在安装目录 `certs/` 下。浏览器首次访问会提示证书不受信任，选择继续访问即可。
- 选择是，需要输入证书与私钥文件路径，证书须为 PEM 格式并包含完整证书链，私钥不能加密。适合由企业 CA 签发证书的正式环境。

启用 HTTPS 后，网关改为只监听 `127.0.0.1:4000`，外部访问统一走 nginx 的 443 端口，80 端口自动 301 跳转到 HTTPS。

如目标机 80 或 443 已被其它服务占用，向导会提示重新输入，此时可改用 9443、9080 等端口，页面链接与跳转会带上实际端口。

如不需要 HTTPS，在这一步选择否；关闭后仅提供 HTTP 访问，生产环境不建议，证书与端口的具体配置见 11.1 节。

### 3.4 向导第 6 步：安装确认

第 6 步，安装确认。这一步把前面所有选择列出来，包括访问地址与 HTTPS 状态，确认无误后输入 y 开始安装，输入其他内容则取消退出，不会改动系统。

![安装向导：安装确认](./安装包使用教程-截图/03-wizard-3.png)

## 4 安装过程说明

确认后进入十一个执行阶段。每个阶段都有编号、当前动作和耗时，长耗时步骤带进度条或计时，不会出现长时间无输出的等待。

![执行阶段：确认后逐阶段显示编号、动作与耗时](./安装包使用教程-截图/04-exec-1.png)

| 阶段 | 动作 | 说明 |
| --- | --- | --- |
| 1/11 | 环境预检 | 检查 root 权限、systemd、磁盘与内存，不足时给出警告 |
| 2/11 | Docker 引擎 | 已安装则显示版本并跳过，否则解压内置的 26.0.1 静态包并注册服务 |
| 3/11 | Docker Compose | 使用包内自带的 v2.29.7 二进制，无需系统安装插件 |
| 4/11 | 复制安装文件 | 复制编排、脚本与配置，带百分比进度 |
| 5/11 | 加载镜像 | 逐个加载六个镜像并显示文件名、大小与耗时，已存在则自动跳过 |
| 6/11 | 生成配置 | 随机生成主密钥、数据库密码、管理员密码，写入 .env 并设为 600 权限 |
| 7/11 | 配置 HTTPS | 生成或导入证书，写入 nginx 配置，网关改为只监听回环，开启 HTTPS 访问 |
| 8/11 | 启动服务 | 拉起六个容器，实时显示已启动数量 |
| 9/11 | 等待服务就绪 | 持续探测健康接口，启用 HTTPS 时额外校验 443 入口，最长等待五分钟 |
| 10/11 | 创建管理员账号 | 用邀请方式创建独立密码的管理账号，成功后关闭环境变量登录作为兜底 |
| 11/11 | 授权检查 | 已授权则继续初始化模型与压缩护栏，未授权则跳过并给出后续指引 |

![最后阶段与安装完成汇总](./安装包使用教程-截图/05-exec-2.png)

第 9 阶段耗时通常在一到两分钟，取决于机器性能。首次启动要初始化数据库结构，慢一些属于正常。

第 10 阶段创建管理员失败时不会中断安装，环境变量登录会保留作为兜底，排查后可执行 `./litellm create-admin` 重试。

## 5 安装结果确认

安装结束时终端会打印访问地址、管理账号、管理密码、主密钥和后续操作提示。安装向导默认启用 HTTPS，此时访问地址为 `https://<本机IP>/ui`，并提示当前使用自签证书；证书替换与关闭 HTTPS 见第 11 章。这些信息只显示一次，同时保存在安装目录的 `.env` 文件里，请立即记录并妥善保管。

![litellm status 与 litellm info](./安装包使用教程-截图/06-status.png)

`./litellm status` 会打印六个容器状态并做一次存活探针（启用 HTTPS 时额外的 nginx 容器也在列表中）。`./litellm info` 打印访问地址、账号和授权状态查询地址，启用 HTTPS 时显示 https 地址。

## 6 授权激活

产品需要导入授权文件才能对外提供服务。未授权状态下，打开管理界面会自动跳转到授权激活页，健康检查、登录页和授权接口保持可用，其余业务接口返回 403。

![未授权时的激活页面](./安装包使用教程-截图/07-activation.png)

第 1 步，下载授权申请码。在激活页点击下载授权申请码，得到一个十六进制文本文件。这个文件包含本机设备信息，用于绑定机器。

第 2 步，提交厂商签发。把申请码文件发给厂商，厂商按申请码签发对应产品的授权文件，签发时可填写设备序列号与订单号。

第 3 步，上传授权文件。拿到签发文件后在激活页点击上传授权文件，选择文件提交。导入成功后页面提示授权有效，产品随即解锁。

导入成功后，激活页的“登录管理控制台”会先引导到登录页，登录后自动回到控制台。未登录直接打开控制台同样会跳到登录页，不会出现空白页面或接口报错。

第 4 步，补做初始化。未授权时安装脚本跳过了预算 Redis、模型初始化与压缩护栏，导入授权后执行一次补做命令。

```bash
cd /opt/litellm
./litellm post-install
```

申请码在导入成功前保持不变，重复下载不会让已签发的授权文件失效。授权状态保存在 `data/license/license.zayk`，容器重建或升级后依然有效，不需要重新导入。

## 7 授权信息查看

导入授权后，在管理界面左侧菜单进入授权信息，可以看到产品名称、版本、机器码、设备序列号、授权状态、有效期、授权日期、授权用户数等信息。

机器码由本机硬件指纹生成，用于识别主机，客户申请授权时报这个值。产品序列号与机器码生成方式一致、取值相同，界面只展示机器码，不重复列示。设备序列号来自厂商签发的授权文件，签发时填写，未填写时不显示该行，适合与合同订单对应。

授权时间按北京时间显示。如需其他时区，修改 `.env` 中的 `LITELLM_PRODUCT_TIMEZONE` 后重启容器。

## 8 日常运维

安装目录下的 `litellm` 是统一运维入口。

![litellm help 命令列表](./安装包使用教程-截图/08-help.png)

| 命令 | 用途 |
| --- | --- |
| `./litellm status` | 查看容器状态并做存活探针，启用 HTTPS 时为六个容器 |
| `./litellm start` / `stop` / `restart` | 启动、停止、重启全部服务 |
| `./litellm logs` | 查看网关日志，加 `-f` 持续跟踪，可跟服务名如 `logs db` |
| `./litellm backup` | 备份数据库到安装目录 `backups/` |
| `./litellm restore <文件>` | 从备份恢复数据库 |
| `./litellm post-install` | 导入授权后补做预算 Redis、模型初始化、压缩护栏 |
| `./litellm info` | 显示访问地址（启用 HTTPS 时显示 https）、账号与授权查询地址 |
| `./litellm version` | 显示当前镜像版本 |

### 8.1 日志与排障

服务异常时先看容器状态，再看对应服务日志。网关日志排在最前，数据库与压缩服务分别用 `db`、`headroom` 指定。

```bash
./litellm status
./litellm logs -f
./litellm logs db
```

### 8.2 数据备份

数据库文件存放在安装目录的 `data/postgres` 下，建议升级或调整配置前先执行一次备份。备份为压缩 SQL 文件，可直接用于恢复。

```bash
./litellm backup
ls -lh backups/
```

启用 HTTPS 时，证书与私钥在 `certs/` 目录下，建议与数据库备份一起归档。迁移到同 IP 的新机器时可复用同一套证书，避免客户端重新信任。

```bash
tar czf /root/litellm-certs-$(date +%F).tar.gz certs/
```

## 9 升级与卸载

### 9.1 升级

升级时保留安装目录与数据，只用新包覆盖文件并重启。安装脚本检测到有效 `.env` 会自动沿用，不会重置密码、密钥和授权。

```bash
cd /opt && tar -zxvf litellm-offline-v1.106.0-zh.71.tar.gz
cd litellm-offline-v1.106.0-zh.71
sudo ./install.sh --skip-images
```

升级前建议先 `./litellm backup`。升级完成后 `./litellm status` 确认容器全部为 healthy，启用 HTTPS 的实例应为六个。

从旧版本升级到本版本时，安装向导会询问是否启用 HTTPS。已启用 HTTPS 的实例升级后保留原有证书与端口配置，无需重新信任；选择关闭 HTTPS 则回到 `0.0.0.0:4000` 的 HTTP 访问。需要调整证书或端口时见第 11 章。

### 9.2 卸载

卸载有三种模式，按需要选择。卸载不可恢复，执行前请先运行 `./litellm backup`，并把 `.env`、`data/license/`、`certs/` 拷贝到安装目录之外。

| 命令 | 效果 |
| --- | --- |
| `./litellm uninstall` | 只停止并移除容器，数据、配置、镜像全部保留 |
| `./litellm uninstall --purge` | 额外删除 data 目录与 .env，保留安装目录 |
| `./litellm uninstall --all` | 完全卸载，容器、网络、数据、.env、镜像与安装目录全部清除 |

![完全卸载的输出](./安装包使用教程-截图/09-uninstall.png)

完全卸载后机器回到未安装状态，可以重新解压安装。卸载脚本按自身所在目录判断安装位置，因此在哪个目录下执行就卸载哪个实例，同一台机器部署多套时不会误删。

`--purge` 与 `--all` 会一并删除 `certs/` 下的证书。如果证书来自企业 CA 且希望重装后继续使用，卸载前先把 `certs/` 备份出来，重装后覆盖回去并重启即可，否则重装会重新生成自签证书，客户端需要重新信任。

### 9.3 常见安装报错

安装到「加载镜像」步骤报 `unexpected EOF` 或 `镜像加载失败`，先检查解压目录 `images/` 下的 tar 大小是否与安装包一致，常见原因是解压过程被中断（断电、重启、SSH 断开），只写入了部分镜像。处理方式：删除解压目录，校验安装包后重新解压，确认 litellm 镜像约 2.1 GiB、headroom 约 1.9 GiB 再重新执行安装。

```bash
cd /opt
rm -rf litellm-offline-v1.106.0-zh.71
sha256sum -c litellm-offline-v1.106.0-zh.71.sha256
tar -zxvf litellm-offline-v1.106.0-zh.71.tar.gz
ls -l litellm-offline-v1.106.0-zh.71/images/
```

### 9.4 干净重装

交付前的测试数据清理、换机部署或安装包升级验证，建议完全卸载后重新安装，避免旧数据、旧镜像和旧证书干扰：

```bash
# 1. 卸载前备份需要保留的数据（可选）
cd /opt/litellm
./litellm backup
cp -a backups certs data/license .env /root/

# 2. 完全卸载，只保留 /opt 下的安装包
./litellm uninstall --all

# 3. 校验安装包后重新解压安装
cd /opt
sha256sum -c litellm-offline-v1.106.0-zh.71.sha256
tar -zxvf litellm-offline-v1.106.0-zh.71.tar.gz
cd litellm-offline-v1.106.0-zh.71
sudo ./install.sh
```

`--all` 只删除该实例自己的安装目录、容器与镜像，不会删除 `/opt` 下的安装包，也不影响同机其它实例。同一台机器上装过多套实例时，需要进入每套实例各自的安装目录分别执行卸载，卸载后用 `docker ps | grep litellm` 确认已无残留容器，再重新安装。重新安装完成后数据为空，需要重新创建管理员、导入授权并在界面配置模型；如需恢复旧数据，用 `./litellm restore` 导入第 1 步备份的 SQL 文件，再把 `certs/`、`data/license/` 与 `.env` 覆盖回新安装目录后重启。

## 10 常见问题

**安装时提示端口已被占用。** 说明该端口有其它服务在监听，向导会直接要求重新输入，换一个端口即可，依赖端口冲突时同样处理。已经部署过一套网关的机器，再次安装必须改用新的端口和项目名。

**第 8 阶段等待很久仍未就绪。** 首次启动需要初始化数据库结构，一到两分钟属正常。超过五分钟仍未就绪，脚本会打印最近日志并退出，此时执行 `./litellm logs` 查看具体原因。

**管理界面打开后一直跳授权页。** 这是未授权状态下的正常行为，健康检查、登录页、授权接口之外的所有请求都会被拦截，导入授权文件后自动恢复。

**授权导入后重启又变成未授权。** 早期版本把授权状态存在容器内，容器重建会丢失。当前版本已把原生授权状态挂载到 `data/license/license.zayk`，升级到最新安装包即可避免。

**申请码下载了两次，厂商按第一次签发的文件导入失败。** 早期版本每次下载都会重新生成申请码，覆盖待签状态。当前版本申请码在导入成功前保持稳定，重复下载不受影响。

**安装时提示镜像加载失败。** 多为磁盘空间不足或安装包不完整。确认根分区剩余空间大于 20 GiB，并用 sha256 校验安装包。

**忘记管理员密码。** 安装时的账号密码保存在 `.env` 的 `UI_USERNAME` 与 `UI_PASSWORD`，可用 `./litellm info` 查看。需要重置时执行 `./litellm create-admin` 重新创建账号。

**如何只重启网关容器。** 执行 `./litellm restart litellm`，只重启网关本身，数据库、缓存与 nginx 保持运行。

**用 https 打开管理界面，浏览器提示证书不受信任。** 安装包默认生成自签证书，浏览器无法验证签发者，属于预期行为。选择继续访问即可；要彻底消除提示，把 `certs/server.crt` 导入客户端受信任根证书，或改用企业 CA 签发的证书，详见 11.1 节。

**https://本机IP:4000 打不开。** 本版本启用 HTTPS 后网关只监听 `127.0.0.1:4000`，不再是外部访问入口。对外请使用 `https://本机IP/ui`；自定义 HTTPS 端口时使用 `https://本机IP:端口/ui`。

**80 或 443 端口被其它服务占用。** 向导会检测并提示重新输入。可改用 `--https-port 9443 --http-port 9080`，或安装时在向导里直接填写这两个端口，跳转会带上实际端口。

**重装后浏览器又提示证书不受信任。** 重装会重新生成自签证书，客户端之前信任的是旧证书。导入新的 `certs/server.crt`，或卸载前备份 `certs/` 并在重装后覆盖回去。

**如何确认 HTTPS 是否生效。** 执行 `curl -kI https://<本机IP>/health/readiness` 返回 200，同时 `curl -I http://<本机IP>/ui` 返回 301 跳转到 https，即表示反向代理工作正常。

## 11 可选配置：HTTPS 与流式响应

本章内容不属于安装与授权主流程，按需配置即可。

### 11.1 HTTPS 访问与证书管理

启用 HTTPS 后，浏览器访问 `https://<本机IP>/ui`。使用自签证书时首次访问会提示连接不安全，选择继续访问即可，这不影响功能与数据安全，只是浏览器无法验证证书签发者。

要消除提示，按客户端环境二选一：

- 导入信任：把安装目录下的 `certs/server.crt` 导入客户端受信任的根证书颁发机构。Windows 双击证书选择“安装证书”，放入“受信任的根证书颁发机构”；macOS 用“钥匙串访问”导入后把该证书设为“始终信任”；Linux 放到 `/usr/local/share/ca-certificates/` 后执行 `update-ca-certificates`。
- 改用正式证书：由企业 CA 签发后按下面任一方式替换。

用参数重装（保留数据，仅更新证书配置）：

```bash
cd /opt/litellm-offline-v1.106.0-zh.71
sudo ./install.sh --cert /path/to/server.crt --key /path/to/server.key
```

手工替换后重启：

```bash
cp /path/to/server.crt /opt/litellm/certs/server.crt
cp /path/to/server.key /opt/litellm/certs/server.key
chmod 600 /opt/litellm/certs/server.key
cd /opt/litellm && ./litellm restart
```

证书要求 PEM 格式，证书文件包含完整证书链，私钥不加密。更换证书后浏览器需要重新确认或重新导入。

如需关闭 HTTPS 回到纯 HTTP：

```bash
cd /opt/litellm-offline-v1.106.0-zh.71
sudo ./install.sh --no-https
```

如需更换端口：

```bash
sudo ./install.sh --https-port 9443 --http-port 9080
```

非 443 端口时，HTTP 跳转与页面链接会自动带上 HTTPS 端口。

### 11.2 流式响应说明

nginx 已关闭响应缓冲，模型调用的流式输出逐 token 返回，不会等生成完成再一次性下发。管理界面的试验场、业务侧 SSE 接口行为与直连网关一致。

## 附录 A 安装参数速查

批量部署或脚本化场景可用参数跳过向导，参数与向导选项一一对应。

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `--dir <目录>` | 安装目录 | `/opt/litellm` |
| `--port <端口>` | 管理界面端口 | 4000 |
| `--prometheus-port <端口>` | 监控端口 | 9090 |
| `--postgres-port <端口>` | 数据库宿主机端口 | 5432 |
| `--redis-port <端口>` | Redis 宿主机端口 | 6379 |
| `--headroom-port <端口>` | 压缩服务宿主机端口 | 8787 |
| `--project-name <名称>` | 容器项目名，同机多套时区分 | litellm |
| `--https` | 启用 HTTPS 访问 | 启用 |
| `--no-https` | 不启用 HTTPS，仅提供 HTTP | 否 |
| `--https-port <端口>` | HTTPS 端口 | 443 |
| `--http-port <端口>` | HTTP 跳转端口 | 80 |
| `--cert <证书文件>` | 使用已有证书，需同时指定 `--key` | 自动生成自签证书 |
| `--key <私钥文件>` | 使用已有私钥 | 自动生成自签证书 |
| `--ui-email <邮箱>` | 管理界面管理员邮箱，同时是登录用户名 | admin@sinocipher.local |
| `--ui-username <用户名>` | 同 `--ui-email`，兼容旧写法 | admin@sinocipher.local |
| `--ui-password <密码>` | 管理界面密码 | 随机生成 |
| `--deepseek-key <key>` | 上游 Key，写入并初始化模型 | 空 |
| `--product-name <名称>` | 授权信息展示的产品名 | 中安云科 AI 安全网关 |
| `--skip-images` | 跳过镜像加载，镜像已在目标机 | 否 |
| `--skip-admin` | 跳过管理员账号创建，保留环境变量登录 | 否 |
| `--skip-docker` | 跳过 Docker 引擎安装 | 否 |
| `--no-seed` | 不初始化模型 | 否 |
| `--no-compression` | 不创建压缩护栏 | 否 |
| `--yes` | 非交互确认，配合参数使用 | 否 |

## 附录 B 运维命令速查

```bash
cd /opt/litellm

./litellm status              # 容器状态与探活
./litellm start               # 启动全部服务
./litellm stop                # 停止全部服务
./litellm restart [服务]      # 重启全部或指定服务
./litellm logs [-f] [服务]    # 日志，-f 跟踪
./litellm backup              # 备份数据库
./litellm restore <文件>      # 恢复数据库
./litellm post-install        # 授权后补做初始化
./litellm create-admin        # 创建或重置管理界面账号
./litellm info                # 访问地址与账号
./litellm version             # 版本
./litellm uninstall [--purge|--all]
```

---

Word 版本见同目录的 `中安云科 AI 安全网关-离线安装包使用教程-v1.106.0-zh.71.docx`，PDF 版本为同名文件，内容与本文件一致。
