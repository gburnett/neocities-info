'use strict';

// Characterisation tests: these pin down what the CLI does *today*, including
// behaviour that is arguably wrong. If a refactor changes one of these, the
// failure is a prompt to decide whether the change is intended.

var test = require('node:test'),
    assert = require('node:assert/strict'),
    childProcess = require('child_process'),
    fs = require('fs'),
    os = require('os'),
    path = require('path'),
    CLI = path.join(__dirname, '..', 'lib', 'index.js'),
    FAKE = path.join(__dirname, 'support', 'fake-environment.js'),
    CREDENTIALS = { username: 'alice', password: 's3cret' };

function info(sitename) {
    return JSON.stringify({ result: 'success', info: { sitename: sitename } });
}

function runCli(args, config) {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neocities-info-test-')),
        logFile = path.join(dir, 'log.json'),
        result = childProcess.spawnSync(process.execPath, ['--require', FAKE, CLI].concat(args), {
            encoding: 'utf8',
            env: Object.assign({}, process.env, {
                FAKE_CONFIG: JSON.stringify(config),
                FAKE_LOG: logFile
            })
        }),
        log = JSON.parse(fs.readFileSync(logFile, 'utf8'));

    fs.rmSync(dir, { recursive: true, force: true });

    return {
        status: result.status,
        stdout: result.stdout,
        stderr: result.stderr,
        prompts: log.promptSchemas,
        events: log.events,
        requests: log.events.filter(function (e) { return e.type === 'request'; })
    };
}

test('asks once for a required username and a hidden, required password', function () {
    var run = runCli([], { credentials: CREDENTIALS, defaultBody: info('alice') });

    assert.deepEqual(run.prompts, [{
        properties: {
            username: { message: 'Username please', required: true },
            password: { message: 'Password please', required: true, hidden: true }
        }
    }]);
});

test('with no arguments, fetches your own site and prints a single JSON object', function () {
    var run = runCli([], { credentials: CREDENTIALS, defaultBody: info('alice') });

    assert.equal(run.status, 0);
    assert.deepEqual(run.requests, [{
        type: 'request',
        method: 'get',
        host: 'neocities.org',
        path: '/api/info',
        auth: 'alice:s3cret'
    }]);
    assert.equal(run.stdout, info('alice') + '\n');
    assert.equal(run.stderr, '');
});

test('with one site name, prints an array containing one response', function () {
    var run = runCli(['kyledrake'], {
        credentials: CREDENTIALS,
        responses: { '/api/info?sitename=kyledrake': info('kyledrake') }
    });

    assert.equal(run.status, 0);
    assert.deepEqual(run.requests.map(function (r) { return r.path; }), ['/api/info?sitename=kyledrake']);
    assert.equal(run.stdout, '[' + info('kyledrake') + ']\n');
});

test('sends your credentials even when looking up someone else\'s site', function () {
    var run = runCli(['kyledrake'], { credentials: CREDENTIALS, defaultBody: info('kyledrake') });

    assert.equal(run.requests[0].auth, 'alice:s3cret');
});

test('with several site names, fetches them one at a time and prints responses in argument order', function () {
    var run = runCli(['kyledrake', 'dragonquest'], {
        credentials: CREDENTIALS,
        responses: {
            '/api/info?sitename=kyledrake': info('kyledrake'),
            '/api/info?sitename=dragonquest': info('dragonquest')
        }
    });

    assert.equal(run.status, 0);
    assert.deepEqual(
        run.events.filter(function (e) { return e.type !== 'prompt.start'; })
            .map(function (e) { return e.type + ' ' + e.path; }),
        [
            'request /api/info?sitename=kyledrake',
            'response /api/info?sitename=kyledrake',
            'request /api/info?sitename=dragonquest',
            'response /api/info?sitename=dragonquest'
        ]
    );
    assert.equal(run.stdout, '[' + info('kyledrake') + ',' + info('dragonquest') + ']\n');
});

test('prints an API error response as ordinary output and still exits 0', function () {
    var error = JSON.stringify({ result: 'error', error_type: 'invalid_auth', message: 'invalid credentials' }),
        run = runCli([], { credentials: CREDENTIALS, defaultBody: error });

    assert.equal(run.status, 0);
    assert.equal(run.stdout, error + '\n');
});

test('an error for one of several sites is included in the array and exits 0', function () {
    var error = JSON.stringify({ result: 'error', error_type: 'site_not_found', message: 'not found' }),
        run = runCli(['kyledrake', 'nosuchsite'], {
            credentials: CREDENTIALS,
            responses: {
                '/api/info?sitename=kyledrake': info('kyledrake'),
                '/api/info?sitename=nosuchsite': error
            }
        });

    assert.equal(run.status, 0);
    assert.equal(run.stdout, '[' + info('kyledrake') + ',' + error + ']\n');
});

test('looks up numeric site names exactly as typed', function () {
    var run = runCli(['1234', '007'], {
        credentials: CREDENTIALS,
        responses: {
            '/api/info?sitename=1234': info('1234'),
            '/api/info?sitename=007': info('007')
        }
    });

    assert.equal(run.status, 0);
    assert.deepEqual(
        run.requests.map(function (r) { return r.path; }),
        ['/api/info?sitename=1234', '/api/info?sitename=007']
    );
    assert.equal(run.stdout, '[' + info('1234') + ',' + info('007') + ']\n');
});

test('a prompt failure escapes the try/catch and crashes with an uncaught exception', function () {
    var run = runCli([], { promptError: 'canceled' });

    assert.notEqual(run.status, 0);
    assert.equal(run.stdout, '');
    assert.match(run.stderr, /Error: canceled/);
    assert.deepEqual(run.requests, []);
});

test('a response that is not JSON crashes the process', function () {
    var run = runCli([], { credentials: CREDENTIALS, defaultBody: '<html>Service Unavailable</html>' });

    assert.notEqual(run.status, 0);
    assert.equal(run.stdout, '');
    assert.match(run.stderr, /SyntaxError/);
});
