#!/bin/zsh
set -eu
cd "${0:A:h:h:h}"
mkdir -p .teamdesk-build
sed '/^@main struct Main/,$d' mac/CodexSidecar.swift > .teamdesk-build/HeaderTest.swift
cat mac/tests/header.swift >> .teamdesk-build/HeaderTest.swift
swiftc mac/Types.swift -parse-as-library -module-cache-path .teamdesk-build/modules .teamdesk-build/HeaderTest.swift -o .teamdesk-build/HeaderTest
.teamdesk-build/HeaderTest
